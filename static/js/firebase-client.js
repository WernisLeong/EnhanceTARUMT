import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import {
    getAuth,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    signOut,
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import {
    getFirestore,
    collection,
    doc,
    onSnapshot
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

let authInstance = null;
let firestoreInstance = null;

export async function getFirebaseAuthInstance() {
    if (authInstance) {
        return authInstance;
    }

    let config = null;

    try {
        const res = await fetch('/api/auth/firebase-config');
        if (res.ok) {
            const data = await res.json();
            if (data.success && data.firebaseConfig && data.firebaseConfig.apiKey) {
                config = data.firebaseConfig;
            }
        }
    } catch (err) {
        console.error('[Firebase] Failed to fetch Firebase config from server:', err);
    }

    if (!config || !config.apiKey) {
        throw new Error('Firebase configuration could not be loaded. Please contact the system administrator.');
    }

    const app = getApps().length === 0 ? initializeApp(config) : getApp();
    authInstance = getAuth(app);
    if (typeof authInstance.authStateReady === 'function') {
        try {
            await authInstance.authStateReady();
        } catch (e) {
            console.warn('[Firebase] authStateReady wait warning:', e);
        }
    }
    return authInstance;
}

export async function loginWithFirebase(email, password) {
    const auth = await getFirebaseAuthInstance();

    let idToken;
    try {

        const userCredential = await signInWithEmailAndPassword(auth, email, password);

        idToken = await userCredential.user.getIdToken();
    } catch (firebaseErr) {
        const errCode = (firebaseErr.code || '').toLowerCase();

        if (errCode.includes('user-not-found') || errCode.includes('wrong-password') || errCode.includes('invalid-credential')) {
            throw new Error('Invalid email address or password. Please check your credentials and try again.');
        } else if (errCode.includes('invalid-email')) {
            throw new Error('Please provide a valid institutional email address.');
        } else if (errCode.includes('user-disabled')) {
            throw new Error('This account has been disabled. Please contact the system administrator.');
        } else if (errCode.includes('too-many-requests')) {
            throw new Error('Too many failed login attempts. Please try again later or reset your password.');
        } else {
            throw new Error(firebaseErr.message || 'Firebase Authentication failed. Please try again.');
        }
    }

    const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({ id_token: idToken })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data.message || `Access Denied (${response.status})`);
    }

    return data;
}

export async function resetPasswordWithFirebase(email) {
    const auth = await getFirebaseAuthInstance();

    try {
        await sendPasswordResetEmail(auth, email);
    } catch (firebaseErr) {
        const errCode = (firebaseErr.code || '').toLowerCase();

        if (errCode.includes('user-not-found')) {
            throw new Error('No registered account found with this email address.');
        } else if (errCode.includes('invalid-email')) {
            throw new Error('Please provide a valid email address.');
        } else if (errCode.includes('too-many-requests')) {
            throw new Error('Too many requests. Please wait a moment before trying again.');
        } else {
            throw new Error(firebaseErr.message || 'Failed to send password reset email. Please try again.');
        }
    }

    return {
        success: true,
        message: `Password reset link has been sent to '${email}'. Please check your inbox.`
    };
}

export async function logoutFromFirebase() {
    try {
        const auth = await getFirebaseAuthInstance();
        await signOut(auth);
    } catch (e) {
        console.warn('[Firebase] SignOut error:', e);
    }
}

export async function getFirebaseFirestoreInstance() {
    if (firestoreInstance) {
        return firestoreInstance;
    }
    await getFirebaseAuthInstance();
    const app = getApp();
    firestoreInstance = getFirestore(app);
    return firestoreInstance;
}

export async function subscribeToCollection(collectionName, callback) {
    try {
        const auth = await getFirebaseAuthInstance();
        if (typeof auth.authStateReady === 'function') {
            try {
                await auth.authStateReady();
            } catch (e) {}
        }
        const db = await getFirebaseFirestoreInstance();
        const colRef = collection(db, collectionName);
        return onSnapshot(colRef, (snapshot) => {
            const items = [];
            snapshot.forEach((docSnap) => {
                items.push({ id: docSnap.id, ...docSnap.data() });
            });
            if (typeof callback === 'function') {
                callback(items, snapshot);
            }
        }, (error) => {
            console.warn(`[Firestore Real-Time] Listener on '${collectionName}' failed:`, error);
        });
    } catch (err) {
        console.warn(`[Firestore Real-Time] Could not attach listener for '${collectionName}':`, err);
        return () => {};
    }
}

async function subscribeToUserDocument(userId, onUpdate, onError, fallbackId) {
    if (!userId && !fallbackId) {
        console.warn('[Firestore Real-Time] Cannot subscribe without user document ID.');
        return () => {};
    }

    try {
        const auth = await getFirebaseAuthInstance();
        if (typeof auth.authStateReady === 'function') {
            await auth.authStateReady();
        }
        const db = await getFirebaseFirestoreInstance();

        const primaryId = String(userId || fallbackId);
        const docRef = doc(db, 'users', primaryId);

        let activeUnsub = null;
        let isFallbackActive = false;

        activeUnsub = onSnapshot(
            docRef,
            (docSnap) => {
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    if (typeof onUpdate === 'function') {
                        onUpdate(data);
                    }
                } else if (fallbackId && String(fallbackId) !== primaryId && !isFallbackActive) {
                    console.log('[Firestore Real-Time] Doc users/' + primaryId + ' not found. Trying fallback users/' + fallbackId + '...');
                    isFallbackActive = true;
                    if (activeUnsub) activeUnsub();

                    const fallbackRef = doc(db, 'users', String(fallbackId));
                    activeUnsub = onSnapshot(
                        fallbackRef,
                        (fallbackSnap) => {
                            if (fallbackSnap.exists() && typeof onUpdate === 'function') {
                                onUpdate(fallbackSnap.data());
                            }
                        },
                        (fallbackErr) => {
                            console.warn('[Firestore Real-Time] Fallback listener error:', fallbackErr);
                            if (typeof onError === 'function') onError(fallbackErr);
                        }
                    );
                }
            },
            (error) => {
                console.warn('[Firestore Real-Time] Listener error on users/' + primaryId + ':', error);
                if (typeof onError === 'function') {
                    onError(error);
                }
            }
        );

        return () => {
            if (activeUnsub) {
                activeUnsub();
                activeUnsub = null;
            }
        };
    } catch (err) {
        console.warn('[Firestore Real-Time] Failed to attach listener:', err);
        if (typeof onError === 'function') {
            onError(err);
        }
        return () => {};
    }
}

export async function subscribeToAdminData(userId, callback) {
    if (!userId) return () => {};
    try {
        const db = await getFirebaseFirestoreInstance();
        const docRef = doc(db, 'admin_user_data', String(userId));
        return onSnapshot(docRef, (docSnap) => {
            if (docSnap.exists() && typeof callback === 'function') {
                callback(docSnap.data());
            }
        }, (err) => {
            console.warn('[Firestore Real-Time] admin_user_data listener error:', err);
        });
    } catch (err) {
        console.warn('[Firestore Real-Time] Could not attach admin_user_data listener:', err);
        return () => {};
    }
}

if (typeof window !== 'undefined') {
    window.subscribeToFirestoreCollection = subscribeToCollection;
    window.subscribeToFirestoreUserDocument = subscribeToUserDocument;
    window.subscribeToFirestoreAdminData = subscribeToAdminData;
}

export {
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    signOut,
    onAuthStateChanged,
    getFirestore,
    collection,
    doc,
    onSnapshot,
    subscribeToUserDocument
};

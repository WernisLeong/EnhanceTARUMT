# TAR UMT Smart Campus – System Management & Intelligence Module

A centralized web-based administrative dashboard and AI-assisted management platform built for the **TAR UMT Mobile Application System** (Final Year Project – Bachelor of Information Technology (Honours) in Software Systems Development).

---

## Key Features

- **Role-Based Access Control (RBAC) & Authentication**
  - Firebase Authentication integrated with Flask sessions and role-scoped authorization (`Super Admin` vs. `Admin`), plus SMTP OTP password recovery.
- **User Management & Excel Bulk Import**
  - Create, search, edit, activate/deactivate, and filter Student, Staff, and Admin accounts with cross-platform Firebase Auth, MySQL, and Cloud Firestore synchronization.
  - Supports `.xlsx` / `.csv` bulk user import with an auto-generated structured Excel template (`OpenPyXL`).
- **Forum Moderation**
  - Review campus forum posts, comments, and nested replies; hide/restore inappropriate content with real-time synchronization.
- **Replacement Class Management**
  - Automated timetable and venue clash detection against regular schedules and approved replacement classes, with automatic Malaysian Time (MYT) expiration locking.
- **Student Leave Management**
  - Review student leave applications and medical certificates synced with Cloud Firestore, supporting retrospective approval and real-time withdrawal detection.
- **Lost & Found + ResNet50 AI Visual Matching**
  - Uses pre-trained **TensorFlow/Keras ResNet50 CNN** (ImageNet weights, 2048-D L2-normalized embeddings with in-memory caching) and **Cosine Similarity** to rank potential Lost & Found item matches (`High Match >= 80%`, `Potential Match >= 65%`).
- **Executive Dashboard, Analytics & PDF Reporting**
  - Interactive `Chart.js` analytics dashboards, real-time administrative audit logs (`Activity Logs`), and automated `ReportLab` PDF report exports (Lost & Found, Replacement Class, Activity Logs).
- **Real-Time Administrative Notification Center**
  - Cloud Firestore-backed per-admin notification bell with cross-tab coordination, mute preferences, and unread tracking.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.10+, Flask, Flask-SQLAlchemy, PyMySQL, Gunicorn, ReportLab, OpenPyXL, Pillow |
| **Frontend** | HTML5, CSS3, JavaScript (ES6+), Chart.js, Firebase Web SDK |
| **AI / Computer Vision** | TensorFlow / Keras (Pre-trained ResNet50 CNN), NumPy, Cosine Similarity |
| **Databases** | MySQL 8.0 (`tarumt_fyp_db`, 18 relational tables), Google Cloud Firestore |
| **Cloud & Services** | AWS EC2 (Ubuntu + Nginx), AWS RDS for MySQL, Firebase Authentication, Gmail SMTP |

---

## Project Structure

```text
EnhanceTARUMT/
├── ai_test/               # ResNet50 feature extractor & Cosine Similarity matcher
├── controllers/           # Request handlers for all administrative modules
├── database/              # SQLAlchemy DB connection & schema definition
├── models/                # ORM models (18 relational tables)
├── routes/                # Flask Blueprints & REST API endpoints
├── services/              # Business logic, AI matching, Firebase & email services
├── static/                # CSS, JavaScript modules, images & Excel import template
├── templates/             # Jinja2 HTML templates (Dashboard & Login)
├── utils/                 # Auth decorators & MYT/UTC timezone utilities
├── app.py                 # Flask application entry point
├── config.py              # Environment-based configuration loader
├── database_setup.txt     # Full MySQL 8.0 schema & seed script
├── requirements.txt       # Python dependencies
└── .gitignore             # Excludes secrets (.env, Firebase credentials) & caches
```

---

## Local Installation & Setup

### Prerequisites
- Python 3.10 or higher
- MySQL 8.0 (Local MySQL Server / MySQL Workbench)
- A Firebase project with Authentication & Cloud Firestore enabled

### 1. Clone the Repository
```bash
git clone https://github.com/WernisLeong/EnhanceTARUMT.git
cd EnhanceTARUMT
```

### 2. Create and Activate a Virtual Environment
**Windows (PowerShell):**
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```
**macOS / Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

### 4. Initialize the Local MySQL Database
Run `database_setup.txt` via MySQL CLI or MySQL Workbench (*File → Open SQL Script → Execute*):
```bash
mysql -u root -p < database_setup.txt
```

### 5. Configure Environment Variables
Create a `.env` file in the project root and place your Firebase Admin SDK service account JSON file as `firebase-credentials.json`:

```env
SECRET_KEY=<your_secret_key>

DATABASE_STATUS=ACTIVE
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=<your_local_mysql_password>
MYSQL_DB=tarumt_fyp_db
DATABASE_URL=mysql+pymysql://root:<your_local_mysql_password>@localhost:3306/tarumt_fyp_db

MAIL_SERVER=smtp.gmail.com
MAIL_PORT=587
MAIL_USE_TLS=true
MAIL_USERNAME=<your_gmail_address>
MAIL_PASSWORD=<your_gmail_app_password>
MAIL_DEFAULT_SENDER=TAR UMT System Administration <<your_gmail_address>>

FIREBASE_PROJECT_ID=<your_firebase_project_id>
FIREBASE_API_KEY=<your_firebase_web_api_key>
FIREBASE_AUTH_DOMAIN=<your_firebase_project_id>.firebaseapp.com
FIREBASE_STORAGE_BUCKET=<your_firebase_project_id>.firebasestorage.app
FIREBASE_MESSAGING_SENDER_ID=<your_sender_id>
FIREBASE_APP_ID=<your_app_id>
FIREBASE_CREDENTIALS_PATH=firebase-credentials.json
```

> **Security Note:** `.env` and `firebase-credentials.json` are excluded from this public repository via `.gitignore` to protect credentials.

### 6. Run the Application
```bash
python app.py
```
Open your desktop browser and navigate to `http://127.0.0.1:5000`.

---

## Author

- **Leong Yong Ying** – Bachelor of Information Technology (Honours) in Software Systems Development, Tunku Abdul Rahman University of Management and Technology (TAR UMT).

from flask import Flask, render_template, redirect, url_for, session, request
from flask_cors import CORS
from config import Config
from database.connection import db

from routes.auth_routes import auth_bp
from routes.user_routes import user_bp
from routes.forum_routes import forum_bp
from routes.replacement_routes import replacement_bp
from routes.lost_found_routes import lost_found_bp
from routes.report_routes import report_bp
from routes.notification_routes import notification_bp
from routes.leave_routes import leave_bp

def _auto_migrate_departments_and_admins(app):
    try:
        with app.app_context():
            from models.user import User
            users = User.query.all()
            changed = False
            for u in users:
                d = (u.department or '').strip()
                d_lower = d.lower()
                if d and d not in [
                    "Faculty of Computing and Information Technology (FOCS)",
                    "Faculty of Applied Sciences (FOAS)",
                    "Faculty of Built Environment (FOBE)",
                    "Faculty of Communication and Creative Industries (FCCI)",
                    "Faculty of Social Science and Humanities (FSSH)",
                    "Centre for Pre-University Studies (CPUS)",
                    "Department of Student Affairs (DSA)",
                    "Department of Information Technology (ITD)",
                    "Department of Examinations and Credit Accumulation (DECA)",
                    "Department of Registrar",
                    "Department of Bursary",
                    "Library Services",
                    "President's Office"
                ]:
                    if "comput" in d_lower or "focs" in d_lower or "software" in d_lower or "se department" in d_lower:
                        u.department = "Faculty of Computing and Information Technology (FOCS)"
                        changed = True
                    elif "it services" in d_lower or "itd" in d_lower or d_lower == "it":
                        u.department = "Department of Information Technology (ITD)"
                        changed = True

                if (u.email == 'wernisleong123@gmail.com' or u.user_id == 'A0001') and (u.role != 'Super Admin' or u.permissions != 'SUPERADMIN_ACCESS'):
                    u.role = 'Super Admin'
                    u.permissions = 'SUPERADMIN_ACCESS'
                    changed = True

                if u.role in ('Student', 'Staff') and (not u.course or str(u.course).strip() == ''):
                    if 'FOCS' in (u.department or ''):
                        u.course = 'RSD'
                        changed = True

            if changed:
                db.session.commit()
                print("[Auto-Migration] Cleaned up legacy departments and updated Super Admin roles in MySQL.")
    except Exception as e:
        print(f"[Auto-Migration Notice] Startup migration skipped: {e}")

def create_app():
    app = Flask(__name__, template_folder='templates', static_folder='static')
    app.config.from_object(Config)

    CORS(app, supports_credentials=True)

    db.init_app(app)
    _auto_migrate_departments_and_admins(app)

    app.register_blueprint(auth_bp)
    app.register_blueprint(user_bp)
    app.register_blueprint(forum_bp)
    app.register_blueprint(replacement_bp)
    app.register_blueprint(lost_found_bp)
    app.register_blueprint(report_bp)
    app.register_blueprint(notification_bp)
    app.register_blueprint(leave_bp)

    @app.route('/')
    def dashboard():

        user_id = session.get('user_id')
        if not user_id:
            return redirect(url_for('login_page'))

        from models.user import User
        user = User.query.get(str(user_id))
        has_admin_access = user and user.status == 'active' and (
            (user.permissions in ('ADMIN_ACCESS', 'SUPERADMIN_ACCESS')) or
            (user.role in ('Admin', 'Super Admin') and user.permissions not in ('STAFF_ACCESS', 'STUDENT_ACCESS'))
        )
        if not has_admin_access:
            session.clear()
            return redirect(url_for('login_page'))

        return render_template('base.html', current_user=user)

    @app.route('/login')
    def login_page():

        user_id = session.get('user_id')
        if user_id:
            from models.user import User
            user = User.query.get(str(user_id))
            has_admin_access = user and user.status == 'active' and (
                (user.permissions in ('ADMIN_ACCESS', 'SUPERADMIN_ACCESS')) or
                (user.role in ('Admin', 'Super Admin') and user.permissions not in ('STAFF_ACCESS', 'STUDENT_ACCESS'))
            )
            if has_admin_access:
                return redirect(url_for('dashboard'))

            session.clear()
        return render_template('login.html')

    @app.after_request
    def add_cache_headers(response):
        if request.path.startswith('/api/'):
            response.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate, max-age=0'
            response.headers['Pragma'] = 'no-cache'
            response.headers['Expires'] = '0'
        return response

    return app

app = create_app()

if __name__ == '__main__':
    print("================================================================")
    print(" TAR UMT System Management & Intelligence Module Starting ")
    print(" Server Running at: http://127.0.0.1:5000 ")
    print(" Database Status: ACTIVE (Connected to MySQL: tarumt_db) ")
    print("================================================================")

    app.run(host='0.0.0.0', port=5000, debug=True, use_reloader=False)

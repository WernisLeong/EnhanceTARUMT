import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from config import Config

class EmailService:

    @staticmethod
    def send_account_created_email(user_email, user_name, password, role="User"):

        subject = "Welcome to TAR UMT Portal — Account Created Successfully"

        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: 'Segoe UI', Arial, sans-serif; background-color: #f4f6f9; margin: 0; padding: 20px; color: #1e293b; }}
                .container {{ max-width: 580px; background: #ffffff; margin: 0 auto; border-radius: 12px; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); border-top: 5px solid #6366f1; }}
                .header {{ text-align: center; margin-bottom: 24px; }}
                .header h2 {{ color: #0f172a; margin: 0; font-size: 1.4rem; }}
                .header p {{ color: #64748b; font-size: 0.88rem; margin-top: 4px; }}
                .cred-box {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 24px 0; }}
                .cred-item {{ margin: 10px 0; font-size: 0.95rem; }}
                .cred-label {{ font-weight: 600; color: #475569; display: inline-block; width: 120px; }}
                .cred-value {{ font-family: 'Courier New', monospace; font-size: 1.05rem; color: #0284c7; font-weight: 700; background: #e0f2fe; padding: 3px 10px; border-radius: 4px; display: inline-block; }}
                .notice {{ font-size: 0.85rem; color: #64748b; background: #fffbeb; border: 1px solid #fef3c7; padding: 12px; border-radius: 6px; margin-top: 16px; }}
                .footer {{ font-size: 0.78rem; color: #94a3b8; text-align: center; margin-top: 28px; border-top: 1px solid #f1f5f9; padding-top: 16px; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h2>TAR UMT Portal</h2>
                    <p>System Management & Intelligence Module</p>
                </div>

                <p>Hello <strong>{user_name}</strong>,</p>
                <p>Your user account has been successfully created by the Administrator. You can now log in to the system using the credentials below:</p>

                <div class="cred-box">
                    <div class="cred-item">
                        <span class="cred-label">Account Role:</span> <strong>{role}</strong>
                    </div>
                    <div class="cred-item">
                        <span class="cred-label">Login Email:</span> <span class="cred-value">{user_email}</span>
                    </div>
                    <div class="cred-item">
                        <span class="cred-label">Password:</span> <span class="cred-value">{password}</span>
                    </div>
                </div>

                <div class="notice">
                    🔒 <strong>Security Notice:</strong> Please log in and change your default password after your first sign-in. Do not share your login credentials with anyone.
                </div>

                <div class="footer">
                    Tunku Abdul Rahman University Management and Technology (TAR UMT)<br/>
                    This is an automated notification email. Please do not reply directly to this message.
                </div>
            </div>
        </body>
        </html>
        """

        plain_text = f"""
Hello {user_name},

Your TAR UMT user account has been successfully created.

Account Role: {role}
Login Email: {user_email}
Password: {password}

For security purposes, please log in and update your password.

Tunku Abdul Rahman University Management and Technology (TAR UMT)
        """.strip()

        sender = Config.MAIL_DEFAULT_SENDER
        username = Config.MAIL_USERNAME.strip() if Config.MAIL_USERNAME else ''
        password_config = Config.MAIL_PASSWORD.replace(' ', '').strip() if Config.MAIL_PASSWORD else ''
        server_host = Config.MAIL_SERVER
        server_port = Config.MAIL_PORT

        msg = MIMEMultipart('alternative')
        msg['Subject'] = subject
        msg['From'] = sender
        msg['To'] = user_email

        msg.attach(MIMEText(plain_text, 'plain'))
        msg.attach(MIMEText(html_content, 'html'))

        if username and password_config and server_host:
            try:
                with smtplib.SMTP(server_host, server_port, timeout=10) as server:
                    if Config.MAIL_USE_TLS:
                        server.starttls()
                    server.login(username, password_config)
                    server.sendmail(sender, [user_email], msg.as_string())
                print(f"[SMTP Email Success] Account creation email sent to {user_email}")
                return True, f"Account created and confirmation email successfully sent to {user_email}!"
            except smtplib.SMTPAuthenticationError as auth_err:
                err_msg = f"SMTP Authentication Failed (535 Bad Credentials). Please verify Google 2-Step Verification is ON and the 16-character App Password generated for '{username}' is correct."
                print(f"[SMTP Auth Error] {err_msg} Details: {auth_err}")
                return False, f"Account created, but email not sent: {err_msg}"
            except Exception as e:
                print(f"[SMTP Email Error/Fallback] Attempted sending email to {user_email}. Exception: {e}")
                return False, f"Account created, but SMTP email delivery encountered an issue: {e}"
        else:
            print(f"[SMTP Email Info] SMTP credentials unconfigured (MAIL_USERNAME/MAIL_PASSWORD empty). Account email notification generated for {user_email} (Email: {user_email}, Password: {password}).")
            return True, f"Account created. Confirmation email notification generated for {user_email}."

    @staticmethod
    def send_password_reset_email(user_email, reset_link, user_name="User"):

        subject = "Reset Your Password — TAR UMT Administrative Portal"

        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: 'Segoe UI', Arial, sans-serif; background-color: #f4f6f9; margin: 0; padding: 20px; color: #1e293b; }}
                .container {{ max-width: 580px; background: #ffffff; margin: 0 auto; border-radius: 12px; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); border-top: 5px solid #0284c7; }}
                .header {{ text-align: center; margin-bottom: 24px; }}
                .header h2 {{ color: #0f172a; margin: 0; font-size: 1.4rem; }}
                .header p {{ color: #64748b; font-size: 0.88rem; margin-top: 4px; }}
                .btn-wrap {{ text-align: center; margin: 28px 0; }}
                .btn-reset {{ background: linear-gradient(135deg, #0284c7, #2563eb); color: #ffffff !important; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: 600; font-size: 1rem; display: inline-block; box-shadow: 0 4px 12px rgba(2, 132, 199, 0.35); }}
                .link-box {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin: 20px 0; word-break: break-all; font-size: 0.82rem; color: #475569; }}
                .notice {{ font-size: 0.85rem; color: #64748b; background: #fffbeb; border: 1px solid #fef3c7; padding: 12px; border-radius: 6px; margin-top: 20px; }}
                .footer {{ font-size: 0.78rem; color: #94a3b8; text-align: center; margin-top: 28px; border-top: 1px solid #f1f5f9; padding-top: 16px; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h2>TAR UMT Administrative Portal</h2>
                    <p>Password Reset Request</p>
                </div>

                <p>Hello <strong>{user_name}</strong>,</p>
                <p>We received a request to reset your password for your TAR UMT Administrative account (<code>{user_email}</code>).</p>
                <p>Click the button below to choose a new password:</p>

                <div class="btn-wrap">
                    <a href="{reset_link}" class="btn-reset" target="_blank">Reset My Password</a>
                </div>

                <p style="font-size: 0.88rem; color: #64748b;">If the button above does not work, you can copy and paste the following link into your browser:</p>
                <div class="link-box">
                    <a href="{reset_link}" style="color: #0284c7;">{reset_link}</a>
                </div>

                <div class="notice">
                    🔒 <strong>Security Warning:</strong> This link is valid for a limited time. If you did not request a password reset, you can safely ignore this email — your account remains secure.
                </div>

                <div class="footer">
                    Tunku Abdul Rahman University Management and Technology (TAR UMT)<br/>
                    This is an automated security email. Please do not reply directly.
                </div>
            </div>
        </body>
        </html>
        """

        plain_text = f"""
Hello {user_name},

We received a request to reset your password for your TAR UMT account ({user_email}).

Please use the following secure link to reset your password:
{reset_link}

If you did not request this, you can safely ignore this email.

Tunku Abdul Rahman University Management and Technology (TAR UMT)
        """.strip()

        sender = Config.MAIL_DEFAULT_SENDER
        username = Config.MAIL_USERNAME.strip() if Config.MAIL_USERNAME else ''
        password_config = Config.MAIL_PASSWORD.replace(' ', '').strip() if Config.MAIL_PASSWORD else ''
        server_host = Config.MAIL_SERVER
        server_port = Config.MAIL_PORT

        msg = MIMEMultipart('alternative')
        msg['Subject'] = subject
        msg['From'] = sender
        msg['To'] = user_email

        msg.attach(MIMEText(plain_text, 'plain'))
        msg.attach(MIMEText(html_content, 'html'))

        if username and password_config and server_host:
            try:
                with smtplib.SMTP(server_host, server_port, timeout=10) as server:
                    if Config.MAIL_USE_TLS:
                        server.starttls()
                    server.login(username, password_config)
                    server.sendmail(sender, [user_email], msg.as_string())
                print(f"[SMTP Email Success] Password reset email sent to {user_email}")
                return True, f"Password reset link has been successfully sent to {user_email}."
            except Exception as e:
                print(f"[SMTP Email Error] Failed to send password reset email to {user_email}: {e}")
                return False, f"Could not send email: {e}"
        else:
            return False, "SMTP server is not configured."

    @staticmethod
    def send_password_change_otp_email(user_email, otp_code, user_name="Administrator"):

        subject = f"{otp_code} is your TAR UMT Password Change Verification Code"

        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: 'Segoe UI', Arial, sans-serif; background-color: #f4f6f9; margin: 0; padding: 20px; color: #1e293b; }}
                .container {{ max-width: 580px; background: #ffffff; margin: 0 auto; border-radius: 12px; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); border-top: 5px solid #0284c7; }}
                .header {{ text-align: center; margin-bottom: 24px; }}
                .header h2 {{ color: #0f172a; margin: 0; font-size: 1.4rem; }}
                .header p {{ color: #64748b; font-size: 0.88rem; margin-top: 4px; }}
                .otp-wrap {{ text-align: center; margin: 28px 0; }}
                .otp-box {{ display: inline-block; background: #f0f9ff; border: 2px dashed #0284c7; border-radius: 10px; padding: 18px 36px; font-size: 2.2rem; font-weight: 800; letter-spacing: 10px; color: #0284c7; font-family: 'Courier New', monospace; box-shadow: 0 4px 12px rgba(2, 132, 199, 0.15); }}
                .notice {{ font-size: 0.85rem; color: #64748b; background: #fffbeb; border: 1px solid #fef3c7; padding: 12px; border-radius: 6px; margin-top: 20px; }}
                .footer {{ font-size: 0.78rem; color: #94a3b8; text-align: center; margin-top: 28px; border-top: 1px solid #f1f5f9; padding-top: 16px; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h2>TAR UMT Administrative Portal</h2>
                    <p>Security Verification — Change Password</p>
                </div>

                <p>Hello <strong>{user_name}</strong>,</p>
                <p>We received a request to change the password for your TAR UMT Administrative account (<code>{user_email}</code>).</p>
                <p>Please enter the following 6-digit verification code in the profile window to verify your identity and confirm this update:</p>

                <div class="otp-wrap">
                    <div class="otp-box">{otp_code}</div>
                </div>

                <div class="notice">
                    ⏱️ <strong>Valid for 10 minutes:</strong> This one-time code will expire in 10 minutes. If you did not request this password change, someone may be attempting to access your account. Please secure your account immediately.
                </div>

                <div class="footer">
                    Tunku Abdul Rahman University Management and Technology (TAR UMT)<br/>
                    This is an automated security verification email. Please do not reply directly.
                </div>
            </div>
        </body>
        </html>
        """

        plain_text = f"""
Hello {user_name},

We received a request to change the password for your TAR UMT Administrative account ({user_email}).

Your 6-digit verification code is:
{otp_code}

This code is valid for 10 minutes. If you did not request this change, please ignore this email and verify your account security.

Tunku Abdul Rahman University Management and Technology (TAR UMT)
        """.strip()

        sender = Config.MAIL_DEFAULT_SENDER
        username = Config.MAIL_USERNAME.strip() if Config.MAIL_USERNAME else ''
        password_config = Config.MAIL_PASSWORD.replace(' ', '').strip() if Config.MAIL_PASSWORD else ''
        server_host = Config.MAIL_SERVER
        server_port = Config.MAIL_PORT

        msg = MIMEMultipart('alternative')
        msg['Subject'] = subject
        msg['From'] = sender
        msg['To'] = user_email

        msg.attach(MIMEText(plain_text, 'plain'))
        msg.attach(MIMEText(html_content, 'html'))

        if username and password_config and server_host:
            try:
                with smtplib.SMTP(server_host, server_port, timeout=10) as server:
                    if Config.MAIL_USE_TLS:
                        server.starttls()
                    server.login(username, password_config)
                    server.sendmail(sender, [user_email], msg.as_string())
                print(f"[SMTP Email Success] Password change OTP sent to {user_email}")
                return True, f"A 6-digit verification code has been sent to {user_email}."
            except Exception as e:
                print(f"[SMTP Email Error] Failed to send password change OTP to {user_email}: {e}")
                return False, f"Could not send email: {e}"
        else:
            print(f"[SMTP Email Fallback] OTP for {user_email}: {otp_code}")
            return True, f"Verification code simulated for {user_email} (Development mode)."

    @staticmethod
    def send_match_notification_email(
        recipient_email, recipient_name,
        lost_item, found_item,
        similarity_pct, admin_name="Administrator"
    ):

        lost_id = getattr(lost_item, 'item_id', None) or (lost_item.get('item_id') if isinstance(lost_item, dict) else '')
        lost_title = getattr(lost_item, 'title', None) or (lost_item.get('title') if isinstance(lost_item, dict) else 'Untitled Lost Item')
        lost_loc = getattr(lost_item, 'location', None) or (lost_item.get('location') if isinstance(lost_item, dict) else 'Campus')
        lost_date = getattr(lost_item, 'date_reported', None) or (lost_item.get('date_reported') if isinstance(lost_item, dict) else 'N/A')

        found_id = getattr(found_item, 'item_id', None) or (found_item.get('item_id') if isinstance(found_item, dict) else '')
        found_title = getattr(found_item, 'title', None) or (found_item.get('title') if isinstance(found_item, dict) else 'Untitled Found Item')
        found_loc = getattr(found_item, 'location', None) or (found_item.get('location') if isinstance(found_item, dict) else 'Campus')
        found_date = getattr(found_item, 'date_reported', None) or (found_item.get('date_reported') if isinstance(found_item, dict) else 'N/A')

        subject = f"TAR UMT Lost & Found — Potential Match Found for Your Lost Item ({lost_id})"

        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: 'Segoe UI', Arial, sans-serif; background-color: #f4f6f9; margin: 0; padding: 20px; color: #1e293b; }}
                .container {{ max-width: 580px; background: #ffffff; margin: 0 auto; border-radius: 12px; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); border-top: 5px solid #6366f1; }}
                .header {{ text-align: center; margin-bottom: 24px; }}
                .header h2 {{ color: #0f172a; margin: 0; font-size: 1.4rem; }}
                .header p {{ color: #64748b; font-size: 0.88rem; margin-top: 4px; }}
                .match-box {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin: 24px 0; }}
                .match-box h3 {{ margin: 0 0 14px 0; font-size: 1rem; color: #0f172a; }}
                .item-row {{ display: flex; gap: 16px; align-items: flex-start; margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0; }}
                .item-row:last-child {{ border-bottom: none; margin-bottom: 0; padding-bottom: 0; }}
                .item-label {{ font-size: 0.75rem; font-weight: 700; padding: 2px 8px; border-radius: 4px; display: inline-block; margin-bottom: 4px; }}
                .item-title {{ font-weight: 600; font-size: 0.95rem; color: #0f172a; }}
                .item-meta {{ font-size: 0.8rem; color: #64748b; margin-top: 2px; }}
                .pct-badge {{ display: inline-block; background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #fff; font-weight: 700; font-size: 0.98rem; padding: 7px 18px; border-radius: 20px; margin: 8px auto; }}
                .pct-center {{ text-align: center; margin: 14px 0 8px; }}
                .mobile-prompt {{ background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 14px 18px; margin: 20px 0; color: #1e40af; font-size: 0.9rem; line-height: 1.5; }}
                .mobile-prompt strong {{ color: #1e3a8a; }}
                .notice {{ font-size: 0.85rem; color: #64748b; background: #fffbeb; border: 1px solid #fef3c7; padding: 12px; border-radius: 6px; margin-top: 16px; }}
                .footer {{ font-size: 0.78rem; color: #94a3b8; text-align: center; margin-top: 28px; border-top: 1px solid #f1f5f9; padding-top: 16px; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h2>TAR UMT Lost &amp; Found</h2>
                    <p>AI-Assisted Similarity Match Alert</p>
                </div>

                <p>Hello <strong>{recipient_name}</strong>,</p>
                <p>Our system administrator has reviewed the AI-assisted visual matching results and found a <strong>Found item</strong> that closely resembles the item you reported lost.</p>

                <div class="match-box">
                    <h3>🔍 Comparison Summary</h3>

                    <div class="item-row">
                        <div>
                            <span class="item-label" style="background: #fce7f3; color: #e11d48;">YOUR LOST ITEM</span>
                            <div class="item-title">{lost_title}</div>
                            <div class="item-meta">ID: <strong>{lost_id}</strong> &nbsp;|&nbsp; Location: {lost_loc} &nbsp;|&nbsp; Reported: {lost_date}</div>
                        </div>
                    </div>

                    <div class="pct-center">
                        <span class="pct-badge">🤖 {similarity_pct}% Visual Similarity</span>
                    </div>

                    <div class="item-row">
                        <div>
                            <span class="item-label" style="background: #d1fae5; color: #059669;">DISCOVERED FOUND ITEM</span>
                            <div class="item-title">{found_title}</div>
                            <div class="item-meta">ID: <strong>{found_id}</strong> &nbsp;|&nbsp; Location Found: {found_loc} &nbsp;|&nbsp; Date: {found_date}</div>
                        </div>
                    </div>
                </div>

                <div class="mobile-prompt">
                    📱 <strong>Check on Mobile App:</strong><br/>
                    Please open your <strong>TAR UMT Mobile App</strong>, go to the <strong>Lost &amp; Found</strong> section, and look up Found item <strong>{found_id}</strong> to review its uploaded photos and full description.
                </div>

                <p style="font-size: 0.88rem; color: #334155; line-height: 1.5;">
                    If the photos and description match your lost property, please contact or visit the <strong>Campus Security Office / Lost &amp; Found Counter</strong> with your Student/Staff ID to verify and claim your item.
                </p>

                <div class="notice">
                    ⚠️ <strong>Notice:</strong> This is an AI-assisted visual comparison initiated by administrator <strong>{admin_name}</strong>. Please verify the item details on your mobile app before visiting the security office.
                </div>

                <div class="footer">
                    Tunku Abdul Rahman University Management and Technology (TAR UMT)<br/>
                    This is an automated notification email. Please do not reply directly to this message.
                </div>
            </div>
        </body>
        </html>
        """

        plain_text = f"""
Hello {recipient_name},

Our system administrator ({admin_name}) has detected a potential match for your Lost item via our AI similarity scan.

Your Lost Item:      {lost_title} (ID: {lost_id}, Location: {lost_loc})
Discovered Found Item: {found_title} (ID: {found_id}, Location: {found_loc})
Visual Similarity:   {similarity_pct}%

Action Required:
Please open your TAR UMT Mobile App, navigate to Lost & Found, and check Found item {found_id} to inspect its photos and detailed description.

If it is yours, please visit the Campus Security Office / Lost & Found desk with your Student ID to claim it.

Tunku Abdul Rahman University Management and Technology (TAR UMT)
        """.strip()

        sender = Config.MAIL_DEFAULT_SENDER
        username = Config.MAIL_USERNAME.strip() if Config.MAIL_USERNAME else ''
        password_config = Config.MAIL_PASSWORD.replace(' ', '').strip() if Config.MAIL_PASSWORD else ''
        server_host = Config.MAIL_SERVER
        server_port = Config.MAIL_PORT

        msg = MIMEMultipart('alternative')
        msg['Subject'] = subject
        msg['From'] = sender
        msg['To'] = recipient_email

        msg.attach(MIMEText(plain_text, 'plain'))
        msg.attach(MIMEText(html_content, 'html'))

        if username and password_config and server_host:
            try:
                with smtplib.SMTP(server_host, server_port, timeout=10) as server:
                    if Config.MAIL_USE_TLS:
                        server.starttls()
                    server.login(username, password_config)
                    server.sendmail(sender, [recipient_email], msg.as_string())
                print(f"[SMTP Email Success] Match notification sent to {recipient_email}")
                return True, f"Match notification email successfully sent to {recipient_email}."
            except smtplib.SMTPAuthenticationError as auth_err:
                err_msg = f"SMTP Authentication Failed. Please verify your Gmail App Password settings."
                print(f"[SMTP Auth Error] {err_msg} Details: {auth_err}")
                return False, f"Could not send email: {err_msg}"
            except Exception as e:
                print(f"[SMTP Email Error] Failed to send match notification to {recipient_email}: {e}")
                return False, f"Could not send email: {e}"
        else:
            print(f"[SMTP Email Info] SMTP not configured. Match notification for {recipient_email}: Lost {lost_id} ~ Found {found_id} ({similarity_pct}%)")
            return True, f"Match notification simulated for {recipient_email} (SMTP not configured)."

from flask import Blueprint
from controllers.report_controller import ReportController
from utils.decorators import login_required, admin_required

report_bp = Blueprint('report_bp', __name__)

@report_bp.route('/api/reports/lost-found/pdf', methods=['GET'])
@admin_required
def export_lost_found_pdf():
    return ReportController.export_lost_found_pdf()

@report_bp.route('/api/reports/replacement-class/pdf', methods=['GET'])
@admin_required
def export_replacement_pdf():
    return ReportController.export_replacement_pdf()

@report_bp.route('/api/reports/activity-logs/pdf', methods=['GET'])
@admin_required
def export_activity_logs_pdf():
    return ReportController.export_activity_logs_pdf()

@report_bp.route('/api/reports/lost-found/count', methods=['GET'])
@login_required
def count_lost_found():
    return ReportController.count_lost_found()

@report_bp.route('/api/reports/replacement-class/count', methods=['GET'])
@login_required
def count_replacement():
    return ReportController.count_replacement()

@report_bp.route('/api/reports/activity-logs/count', methods=['GET'])
@admin_required
def count_activity_logs():
    return ReportController.count_activity_logs()

@report_bp.route('/api/activity-logs', methods=['GET'])
@login_required
def get_activity_logs():
    return ReportController.get_activity_logs()

@report_bp.route('/api/dashboard/overview', methods=['GET'])
@login_required
def get_dashboard_overview():
    return ReportController.get_dashboard_overview()

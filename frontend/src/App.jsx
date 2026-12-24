import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ToastProvider } from "./pages/components/common/ToastContext";

// =====================================================
// ADMIN
// =====================================================

import Index from "./pages/index";
import AdminLogin from "./pages/admin/AdminLogin";
import { AdminPanelLayout } from "./pages/components/admin/AdminSidebar";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminProfile from "./pages/admin/AdminProfile";
import AdminChangePassword from "./pages/admin/AdminChangePassword";
import AddStudent from "./pages/admin/students/AddStudent";
import ManageStudents from "./pages/admin/students/ManageStudents";
import EditStudent from "./pages/admin/students/EditStudent";
import ViewStudent from "./pages/admin/students/ViewStudent";
import AddRoom from "./pages/admin/rooms/AddRoom";
import ViewRoom from "./pages/admin/rooms/ViewRoom";
import EditRoom from "./pages/admin/rooms/EditRoom";
import ManageRooms from "./pages/admin/rooms/ManageRooms";
import FeesDashboard from "./pages/admin/fees/FeesDashboard";
import FeeRecords from "./pages/admin/fees/FeeRecords";
import PendingFees from "./pages/admin/fees/PendingFees";
import StudentFeeDetails from "./pages/admin/fees/StudentFeeDetails";
import FeeStructures from "./pages/admin/fees/FeeStructures";
import AssignFees from "./pages/admin/fees/AssignFees";
import FeeInvoices from "./pages/admin/fees/FeeInvoices";
import FeeReports from "./pages/admin/fees/FeeReports";
import ViewComplaints from "./pages/admin/complaints/ViewComplaints";
import ManageGround from "./pages/admin/cricketbox/ManageGround";
import AddGround from "./pages/admin/cricketbox/AddGround";
import EditGround from "./pages/admin/cricketbox/EditGround";
import BookingHistory from "./pages/admin/cricketbox/BookingHistory";
import Reports from "./pages/admin/cricketbox/Reports";
import ManageStaff from "./pages/admin/staff/ManageStaff";
import AddStaff from "./pages/admin/staff/AddStaff";
import EditStaff from "./pages/admin/staff/EditStaff";
import AddRector from "./pages/admin/rector/AddRector";
import ManageRector from "./pages/admin/rector/ManageRector";
import EditRector from "./pages/admin/rector/EditRector";
import SalaryManagement from "./pages/admin/salary/SalaryManagement";
import LeaveManagement from "./pages/admin/leaves/LeaveManagement";
import AttendanceManagement from "./pages/admin/attendance/AttendanceManagement";
import MyLeaves from "./pages/employee/MyLeaves";
import MyAttendance from "./pages/employee/MyAttendance";
import AdminAnnouncements from "./pages/admin/announcements/Announcements";
import AddAnnouncement from "./pages/admin/announcements/AddAnnouncement";
import EditAnnouncement from "./pages/admin/announcements/EditAnnouncement";
import AdminViewAnnouncement from "./pages/admin/announcements/ViewAnnouncement";
import AdminCancellations from "./pages/admin/cancellation/AdminCancellations";
import AdminCancellationDetails from "./pages/admin/cancellation/AdminCancellationDetails";

// =====================================================
// RECTOR
// =====================================================

import RectorLogin from "./pages/rector/RectorLogin";
import RectorDashboard from "./pages/rector/RectorDashboard";
import RectorManageRooms from "./pages/rector/rooms/ManageRooms";
import RectorViewRoom from "./pages/rector/rooms/ViewRoom";
import RoomAllocation from "./pages/rector/rooms/RoomAllocation";
import RoomDeallocation from "./pages/rector/rooms/RoomDeallocation";
import RectorCricketBox from "./pages/rector/cricketbox/RectorCricketBox";
import RectorCricketBookings from "./pages/rector/cricketbox/RectorCricketBookings";
import RectorCricketBookingDetails from "./pages/rector/cricketbox/RectorCricketBookingDetails";
import GatePass from "./pages/rector/gatepass/GatePass";
import RectorComplaints from "./pages/rector/complaints/Complaints";
import RectorAnnouncements from "./pages/rector/announcements/Announcements";
import RectorViewAnnouncement from "./pages/rector/announcements/ViewAnnouncement";
import RectorVisitors from "./pages/rector/visitor/RectorVisitors";
import RectorViewVisitor from "./pages/rector/visitor/RectorViewVisitor";
import RectorCancellations from "./pages/rector/cancellation/RectorCancellations";
import RectorCancellationDetails from "./pages/rector/cancellation/RectorCancellationDetails";
import RectorViewStudent from "./pages/rector/students/RectorViewStudent";

// =====================================================
// STUDENTS
// =====================================================

import StudentLogin from "./pages/student/StudentLogin";
import StudentDashboard from "./pages/student/StudentDashboard";
import MyProfile from "./pages/student/profile/MyProfile";
import EditProfile from "./pages/student/profile/EditProfile";
import MyRoom from "./pages/student/room/MyRoom";
import CricketBox from "./pages/student/cricketbox/CricketBox";
import CricketBooking from "./pages/student/cricketbox/CricketBooking";
import CricketBookingDetails from "./pages/student/cricketbox/CricketBookingDetails";
import MyCricketBookings from "./pages/student/cricketbox/MyCricketBookings";
import MyGatePass from "./pages/student/gatepass/MyGatePass";
import ApplyGatePass from "./pages/student/gatepass/ApplyGatePass";
import ViewGatePass from "./pages/student/gatepass/ViewGatePass";
import StudentComplaints from "./pages/student/complaints/Complaints";
import NewComplaint from "./pages/student/complaints/NewComplaint";
import ViewComplaint from "./pages/student/complaints/ViewComplaint";
import MyFees from "./pages/student/fees/MyFees";
import StudentAnnouncements from "./pages/student/announcements/Announcements";
import StudentViewAnnouncement from "./pages/student/announcements/ViewAnnouncement";
import StudentMyLeave from "./pages/student/leave/MyLeave";
import StudentApplyLeave from "./pages/student/leave/ApplyLeave";
import StudentNotifications from "./pages/student/notifications/Notifications";
import StudentParentVisitor from "./pages/student/services/ParentVisitor";
import StudentApplyVisitor from "./pages/student/visitor/ApplyVisitor";
import StudentViewVisitor from "./pages/student/visitor/ViewVisitor";
import StudentHostelCancellation from "./pages/student/services/HostelCancellation";
import StudentPortalGuard from "./pages/components/student/StudentPortalGuard";

// =====================================================
// PARENT GATE PASS
// =====================================================

import ParentGatePass from "./pages/parent/gatepass/ParentGatePass";
import ParentVerifyOtp from "./pages/parent/gatepass/ParentVerifyOtp";

// =====================================================
// STAFF
// =====================================================

import StaffLogin from "./pages/staff/StaffLogin";
import StaffDashboard from "./pages/staff/StaffDashboard";
import StaffChangePassword from "./pages/staff/StaffChangePassword";
import StaffProfile from "./pages/staff/StaffProfile";

import StaffCricketDashboard from "./pages/staff/cricketbox/StaffCricketDashboard";
import StaffCricketProfile from "./pages/staff/cricketbox/StaffCricketProfile";
import StaffCricketAnnouncements from "./pages/staff/cricketbox/StaffCricketAnnouncements";
import StaffCricketAnnouncementView from "./pages/staff/cricketbox/StaffCricketAnnouncementView";
import StaffCricketAttendance from "./pages/staff/cricketbox/StaffCricketAttendance";
import StaffCricketQRScanner from "./pages/staff/cricketbox/StaffCricketQRScanner";
import StaffCricketBookingHistory from "./pages/staff/cricketbox/StaffCricketBookingHistory";
import StaffCricketBookingDetail from "./pages/staff/cricketbox/StaffCricketBookingDetail";
import StaffCricketScanHistory from "./pages/staff/cricketbox/StaffCricketScanHistory";
import StaffComplaints from "./pages/staff/complaints/Complaints";
import StaffComplaintDetail from "./pages/staff/complaints/ComplaintDetail";
import StaffAnnouncements from "./pages/staff/announcements/Announcements";
import StaffViewAnnouncement from "./pages/staff/announcements/ViewAnnouncement";

// =====================================================
// SECURITY
// =====================================================

import SecurityLogin from "./pages/security/SecurityLogin";
import SecurityDashboard from "./pages/security/SecurityDashboard";
import ScanGatePass from "./pages/security/gatepass/ScanGatePass";
import AllowExit from "./pages/security/gatepass/AllowExit";
import AllowEntry from "./pages/security/gatepass/AllowEntry";
import VisitorScanner from "./pages/security/visitor/VisitorScanner";
import VisitorsInside from "./pages/security/visitor/VisitorsInside";
import VisitorHistory from "./pages/security/visitor/VisitorHistory";
import SecurityHostelCheckout from "./pages/security/cancellation/SecurityHostelCheckout";

import MySalary from "./pages/salary/MySalary";
import ComplaintRating from "./pages/complaints/ComplaintRating";

// =====================================================
// MAIN APP
// =====================================================

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
      <Routes>
        {/* =========================================
                    DEFAULT INDEX / HOME PAGE
                   ========================================= */}

        <Route path="/" element={<Index />} />

        {/* =========================================
                    ADMIN LOGIN
                    ========================================= */}

        <Route path="/admin/login" element={<AdminLogin />} />

        <Route element={<AdminPanelLayout />}>
        <Route path="/admin/dashboard" element={<AdminDashboard />} />

        <Route path="/admin/profile" element={<AdminProfile />} />

        <Route
          path="/admin/change-password"
          element={<AdminChangePassword />}
        />

        <Route path="/admin/students/add" element={<AddStudent />} />

        <Route path="/admin/students" element={<ManageStudents />} />

        <Route path="/admin/students/edit/:id" element={<EditStudent />} />

        <Route path="/admin/students/view/:id" element={<ViewStudent />} />

        <Route path="/admin/rooms/add" element={<AddRoom />} />

        <Route path="/admin/rooms" element={<ManageRooms />} />

        <Route path="/admin/rooms/view/:id" element={<ViewRoom />} />

        <Route path="/admin/rooms/edit/:id" element={<EditRoom />} />

        <Route path="/admin/fees" element={<FeesDashboard />} />
        <Route path="/admin/fees/structures" element={<FeeStructures />} />
        <Route path="/admin/fees/assign" element={<AssignFees />} />
        <Route path="/admin/fees/invoices" element={<FeeInvoices />} />
        <Route path="/admin/fees/reports" element={<FeeReports />} />

        <Route path="/admin/fees/records" element={<FeeRecords />} />

        <Route path="/admin/fees/pending" element={<PendingFees />} />

        <Route path="/admin/fees/student/:id" element={<StudentFeeDetails />} />

        <Route path="/admin/complaints" element={<ViewComplaints />} />

        <Route path="/admin/cricket-box" element={<ManageGround />} />

        <Route path="/admin/cricket-box/add" element={<AddGround />} />

        <Route path="/admin/cricket-box/edit/:id" element={<EditGround />} />

        <Route
          path="/admin/cricket-box/booking-history"
          element={<BookingHistory />}
        />

        <Route path="/admin/cricket-box/reports" element={<Reports />} />

        <Route path="/admin/staff" element={<ManageStaff />} />

        <Route path="/admin/staff/add" element={<AddStaff />} />

        <Route path="/admin/staff/edit/:id" element={<EditStaff />} />

        <Route path="/admin/rectors" element={<ManageRector />} />
        <Route path="/admin/rectors/add" element={<AddRector />} />
        <Route path="/admin/rectors/edit/:id" element={<EditRector />} />

        <Route path="/admin/salary/staff" element={<SalaryManagement />} />

        <Route path="/admin/salary/rector" element={<SalaryManagement />} />

        <Route path="/admin/salary/pending" element={<SalaryManagement />} />

        <Route path="/admin/salary/history" element={<SalaryManagement />} />

        <Route path="/admin/salary/slips" element={<SalaryManagement />} />

        <Route path="/admin/leaves" element={<LeaveManagement />} />
        <Route path="/admin/attendance" element={<AttendanceManagement />} />

        <Route path="/admin/announcements" element={<AdminAnnouncements />} />
        <Route path="/admin/announcements/add" element={<AddAnnouncement />} />
        <Route path="/admin/announcements/edit/:id" element={<EditAnnouncement />} />
        <Route path="/admin/announcements/view/:id" element={<AdminViewAnnouncement />} />
        <Route path="/admin/hostel-cancellation" element={<AdminCancellations />} />
        <Route path="/admin/hostel-cancellation/:id" element={<AdminCancellationDetails />} />

        <Route
          path="/admin/salary"
          element={<Navigate to="/admin/salary/staff" replace />}
        />
        </Route>

        {/* =========================================
                    RECTOR DASHBOARD
                    ========================================= */}

        <Route path="/rector/login" element={<RectorLogin />} />

        <Route path="/rector/dashboard" element={<RectorDashboard />} />

        <Route path="/rector/rooms" element={<RectorManageRooms />} />

        <Route path="/rector/rooms/view/:id" element={<RectorViewRoom />} />

        <Route path="/rector/rooms/allocation" element={<RoomAllocation />} />

        <Route
          path="/rector/rooms/deallocation"
          element={<RoomDeallocation />}
        />

        <Route path="/rector/cricket-box" element={<RectorCricketBox />} />

        <Route
          path="/rector/cricket-box/bookings"
          element={<RectorCricketBookings />}
        />

        <Route
          path="/rector/cricket-box/bookings/:id"
          element={<RectorCricketBookingDetails />}
        />

        <Route path="/rector/gatepass" element={<GatePass />} />

        <Route path="/rector/complaints" element={<RectorComplaints />} />

        <Route path="/rector/salary" element={<MySalary />} />
        <Route path="/rector/leaves" element={<MyLeaves />} />
        <Route path="/rector/attendance" element={<MyAttendance />} />
        <Route path="/rector/students/:id" element={<RectorViewStudent />} />
        <Route path="/rector/announcements" element={<RectorAnnouncements />} />
        <Route path="/rector/announcements/view/:id" element={<RectorViewAnnouncement />} />
        <Route path="/rector/parent-visitor" element={<RectorVisitors />} />
        <Route path="/rector/parent-visitor/view/:id" element={<RectorViewVisitor />} />
        <Route path="/rector/hostel-cancellation" element={<RectorCancellations />} />
        <Route path="/rector/hostel-cancellation/:id" element={<RectorCancellationDetails />} />

        {/* =========================================
                    STUDENT DASHBOARD
                    ========================================= */}

        <Route path="/student/login" element={<StudentLogin />} />

        <Route path="/student/dashboard" element={<StudentPortalGuard><StudentDashboard /></StudentPortalGuard>} />

        <Route path="/student/profile" element={<StudentPortalGuard><MyProfile /></StudentPortalGuard>} />

        <Route path="/student/profile/edit" element={<StudentPortalGuard><EditProfile /></StudentPortalGuard>} />

        <Route path="/student/room" element={<StudentPortalGuard><MyRoom /></StudentPortalGuard>} />

        <Route path="/student/cricketbox" element={<StudentPortalGuard><CricketBox /></StudentPortalGuard>} />

        <Route path="/student/cricket-box/book" element={<StudentPortalGuard><CricketBooking /></StudentPortalGuard>} />

        <Route
          path="/student/cricket-box/bookings"
          element={<StudentPortalGuard><MyCricketBookings /></StudentPortalGuard>}
        />

        <Route
          path="/student/cricket-box/bookings/:id"
          element={<StudentPortalGuard><CricketBookingDetails /></StudentPortalGuard>}
        />

        <Route path="/student/fees" element={<StudentPortalGuard><MyFees /></StudentPortalGuard>} />
        <Route path="/student/announcements" element={<StudentPortalGuard><StudentAnnouncements /></StudentPortalGuard>} />
        <Route path="/student/announcements/view/:id" element={<StudentPortalGuard><StudentViewAnnouncement /></StudentPortalGuard>} />
        <Route path="/student/leaves" element={<StudentPortalGuard><StudentMyLeave /></StudentPortalGuard>} />
        <Route path="/student/leave" element={<StudentPortalGuard><StudentMyLeave /></StudentPortalGuard>} />
        <Route path="/student/apply-leave" element={<StudentPortalGuard><StudentApplyLeave /></StudentPortalGuard>} />
        <Route path="/student/leave/apply" element={<StudentPortalGuard><StudentApplyLeave /></StudentPortalGuard>} />
        <Route path="/student/notifications" element={<StudentPortalGuard><StudentNotifications /></StudentPortalGuard>} />
        <Route path="/student/parent-visitor" element={<StudentPortalGuard><StudentParentVisitor /></StudentPortalGuard>} />
        <Route path="/student/parent-visitor/apply" element={<StudentPortalGuard><StudentApplyVisitor /></StudentPortalGuard>} />
        <Route path="/student/parent-visitor/view/:id" element={<StudentPortalGuard><StudentViewVisitor /></StudentPortalGuard>} />
        <Route path="/student/hostel-cancellation" element={<StudentPortalGuard allowWhenRestricted><StudentHostelCancellation /></StudentPortalGuard>} />
        <Route path="/student/gatepass" element={<StudentPortalGuard><MyGatePass /></StudentPortalGuard>} />

        <Route path="/student/gatepass/apply" element={<StudentPortalGuard><ApplyGatePass /></StudentPortalGuard>} />

        <Route
          path="/student/gatepass/view/:gatePassId"
          element={<StudentPortalGuard><ViewGatePass /></StudentPortalGuard>}
        />

        <Route path="/student/complaints" element={<StudentPortalGuard><StudentComplaints /></StudentPortalGuard>} />

        <Route path="/student/complaints/new" element={<StudentPortalGuard><NewComplaint /></StudentPortalGuard>} />

        <Route
          path="/student/complaints/view/:id"
          element={<StudentPortalGuard><ViewComplaint /></StudentPortalGuard>}
        />

        {/* =========================================
                    PARENT GATE PASS
                   ========================================= */}

        <Route
          path="/parent/gatepass/verify-otp/:gatePassId"
          element={<ParentVerifyOtp />}
        />

        <Route
          path="/parent/gatepass/:gatePassId"
          element={<ParentGatePass />}
        />

        {/* =========================================
                    STAFF DASHBOARD
                    ========================================= */}

        <Route path="/staff/login" element={<StaffLogin />} />
        <Route path="/staff/dashboard" element={<StaffDashboard />} />
        <Route
          path="/staff/change-password"
          element={<StaffChangePassword />}
        />
        <Route path="/staff/profile" element={<StaffProfile />} />

        <Route path="/staff/salary" element={<MySalary />} />
        <Route path="/staff/leaves" element={<MyLeaves />} />
        <Route path="/staff/attendance" element={<MyAttendance />} />

        <Route path="/staff/cricket-box" element={<StaffCricketDashboard />} />
        <Route path="/staff/cricket-box/profile" element={<StaffCricketProfile />} />
        <Route path="/staff/cricket-box/announcements" element={<StaffCricketAnnouncements />} />
        <Route path="/staff/cricket-box/announcements/view/:id" element={<StaffCricketAnnouncementView />} />
        <Route path="/staff/cricket-box/attendance" element={<StaffCricketAttendance />} />
        <Route
          path="/staff/cricket-box/scan"
          element={<StaffCricketQRScanner />}
        />
        <Route path="/staff/cricket-box/bookings" element={<StaffCricketBookingHistory />} />
        <Route path="/staff/cricket-box/bookings/:id" element={<StaffCricketBookingDetail />} />
        <Route
          path="/staff/cricket-box/history"
          element={<StaffCricketScanHistory />}
        />

        <Route path="/staff/complaints" element={<StaffComplaints />} />
        <Route path="/staff/complaints/:id" element={<StaffComplaintDetail />} />
        <Route path="/staff/announcements" element={<StaffAnnouncements />} />
        <Route path="/staff/announcements/view/:id" element={<StaffViewAnnouncement />} />

        {/* =========================================
                    SECURITY DASHBOARD
                    ========================================= */}

        <Route path="/security/login" element={<SecurityLogin />} />

        <Route path="/security/dashboard" element={<SecurityDashboard />} />

        <Route path="/security/gatepass/scan" element={<ScanGatePass />} />

        <Route path="/security/gatepass/exit" element={<AllowExit />} />
        <Route path="/security/gatepass/entry" element={<AllowEntry />} />
        <Route path="/security/visitor-scanner" element={<VisitorScanner />} />
        <Route path="/security/visitors-inside" element={<VisitorsInside />} />
        <Route path="/security/visitor-history" element={<VisitorHistory />} />
        <Route path="/security/hostel-checkout" element={<SecurityHostelCheckout />} />



        <Route path="/complaint-rating/:token" element={<ComplaintRating />} />

        {/* =========================================
                    UNKNOWN URL
                   ========================================= */}

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;

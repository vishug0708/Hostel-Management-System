const express = require("express");

const router = express.Router();

const {
    generateMonthly,
    getAllSalary,
    getStaffSalary,
    getRectorSalary,
    getPendingSalary,
    getSalaryHistory,
    getSalaryById,
    paySalary,
    getSalaryReceipt,
    downloadSalaryReceiptPdf,
    getAdminSalaryNotifications,
    markAdminSalaryNotificationRead,
    createSalaryCheckoutOrder,
    verifySalaryCheckoutPayment
} = require("../controllers/adminSalaryController");

router.post("/generate-monthly", generateMonthly);

router.get("/notifications", getAdminSalaryNotifications);
router.patch("/notifications/:id/read", markAdminSalaryNotificationRead);

router.get("/staff", getStaffSalary);
router.get("/rector", getRectorSalary);
router.get("/pending", getPendingSalary);
router.get("/history", getSalaryHistory);

router.get("/", getAllSalary);

router.get("/:id/receipt/pdf", downloadSalaryReceiptPdf);
router.get("/:id/receipt", getSalaryReceipt);
router.get("/:id", getSalaryById);

router.post("/:id/create-order", createSalaryCheckoutOrder);
router.post("/:id/verify-payment", verifySalaryCheckoutPayment);
router.patch("/:id/pay", paySalary);

module.exports = router;

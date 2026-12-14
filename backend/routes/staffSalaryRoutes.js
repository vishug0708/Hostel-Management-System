const express = require("express");
const router = express.Router();
const staffAuthMiddleware = require("../middleware/staffAuthMiddleware");
const {
    getMySalary,
    getMySalaryReceipt,
    downloadMySalaryReceiptPdf
} = require("../controllers/staffSalaryController");

router.get("/", staffAuthMiddleware, getMySalary);
router.get("/:id/receipt/pdf", staffAuthMiddleware, downloadMySalaryReceiptPdf);
router.get("/:id/receipt", staffAuthMiddleware, getMySalaryReceipt);

module.exports = router;

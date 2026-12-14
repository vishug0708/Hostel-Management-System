const express = require("express");
const router = express.Router();
const {
    getMySalary,
    getMySalaryReceipt,
    downloadMySalaryReceiptPdf
} = require("../controllers/rectorSalaryController");

router.get("/", getMySalary);
router.get("/:id/receipt/pdf", downloadMySalaryReceiptPdf);
router.get("/:id/receipt", getMySalaryReceipt);

module.exports = router;

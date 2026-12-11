const express = require("express");

const router = express.Router();

const {
    razorpayPayoutWebhook
} = require("../controllers/razorpayWebhookController");
const {
    processCancellationRefundWebhook
} = require("../services/cancellationService");

router.post(
    "/razorpayx/payout",
    express.raw({
        type: "application/json"
    }),
    (req, res, next) => {
        try {
            if (!req.rawBody && Buffer.isBuffer(req.body)) {
                req.rawBody = req.body;
                req.body = JSON.parse(req.body.toString("utf8"));
            }
            next();
        } catch (error) {
            return res.status(400).json({
                success: false,
                message: "Invalid webhook JSON."
            });
        }
    },
    razorpayPayoutWebhook
);

router.post(
    "/razorpay-cancellation",
    (req, res, next) => {
        if (Buffer.isBuffer(req.body)) {
            try {
                req.rawBody = req.body;
                req.body = JSON.parse(req.body.toString("utf8"));
            } catch {
                return res.status(400).json({ success: false, message: "Invalid webhook JSON." });
            }
        }
        next();
    },
    async (req, res) => {
        try {
            const rawBody = req.rawBody || (Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {})));
            const signature = req.headers["x-razorpay-signature"];
            const result = await processCancellationRefundWebhook({
                rawBody,
                signature,
                body: req.body
            });
            return res.status(result.statusCode || 200).json(result);
        } catch (err) {
            return res.status(500).json({ success: false, message: err.message });
        }
    }
);

module.exports = router;
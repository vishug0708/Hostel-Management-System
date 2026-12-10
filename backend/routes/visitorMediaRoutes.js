const express = require("express");
const { serveSignedVisitorPhoto } = require("../services/visitorPhotoStorageService");

const router = express.Router();

router.get("/photo/:memberId", serveSignedVisitorPhoto);

module.exports = router;

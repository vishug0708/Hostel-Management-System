const operations = require("../operations/securityController");
const db = require("../config/database");
const { enrichGatePassRecord, getGatePassSchemaCapabilities } = require("../utils/gatePassHelpers");

// ===============================
// GET SECURITY PROFILE
// ===============================
const getSecurityProfile = async (req, res) => {
  try {
    const securityId = req.params.id;

    const [rows] = await db.run(operations.readSecurity1, [securityId]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Security user not found.",
      });
    }

    res.json({
      success: true,
      security: rows[0],
    });
  } catch (error) {
    console.error("Get Security Profile Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch security profile.",
      error: error.message,
    });
  }
};

// ===============================
// SECURITY DASHBOARD
// ===============================
const getSecurityDashboard = async (req, res) => {
  try {
    const securityId = req.params.id;

    // Check security user
    const [securityRows] = await db.run(operations.readSecurity2, [securityId]);

    if (securityRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Security user not found.",
      });
    }

    // Total gate passes
    const [totalRows] = await db.run(operations.readGatePass9, []);

    // Active / approved gate passes
    const [activeRows] = await db.run(operations.readGatePass10, []);

    // Students currently outside
    const [outsideRows] = await db.run(operations.readGatePass11, []);

    // Completed gate passes
    const [completedRows] = await db.run(operations.readGatePass12, []);

    let visitorsInside = 0;
    let activeVisitorPasses = 0;
    try {
      const [insideVisRows] = await db.run(operations.readVisitorMembers3, []);
      visitorsInside = Number(insideVisRows[0]?.total || 0);

      const [activeVisRows] = await db.run(operations.readVisitorMembers4, []);
      activeVisitorPasses = Number(activeVisRows[0]?.total || 0);
    } catch (visErr) {
      if (visErr.code !== "ER_NO_SUCH_TABLE" && visErr.code !== "ER_BAD_FIELD_ERROR") {
        throw visErr;
      }
    }

    let pendingHostelCheckouts = 0;
    try {
      const [hcRows] = await db.run(operations.readHostelCancellationCheckout5, []);
      pendingHostelCheckouts = Number(hcRows[0]?.total || 0);
    } catch (hcErr) {
      if (hcErr.code !== "ER_NO_SUCH_TABLE" && hcErr.code !== "ER_BAD_FIELD_ERROR") {
        throw hcErr;
      }
    }

    res.json({
      success: true,

      security: securityRows[0],

      stats: {
        totalGatePasses: totalRows[0].total,
        activeGatePasses: activeRows[0].total,
        studentsOutside: outsideRows[0].total,
        completedGatePasses: completedRows[0].total,
        visitorsInside,
        activeVisitorPasses,
        pendingHostelCheckouts,
      },
    });
  } catch (error) {
    console.error("Security Dashboard Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch security dashboard.",
      error: error.message,
    });
  }
};

// ===============================
// GET SECURITY GATE PASS SUMMARY
// ===============================
const getSecurityGatePassSummary = async (req, res) => {
  try {
    const caps = await getGatePassSchemaCapabilities(db);
    const [rows] = await db.run(operations.readGatePass13, []);

    res.json({
      success: true,
      gatePasses: rows.map((row) => enrichGatePassRecord(row)),
    });
  } catch (error) {
    console.error("Security Gate Pass Summary Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch gate pass records.",
      error: error.message,
    });
  }
};

module.exports = {
  getSecurityProfile,
  getSecurityDashboard,
  getSecurityGatePassSummary,
};

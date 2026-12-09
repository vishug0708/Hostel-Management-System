const sanitizePlainText = (value) => {
    if (value === undefined || value === null) return "";
    return String(value)
        .replace(/<[^>]*>/g, "")
        .replace(/\r\n/g, "\n")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .trim();
};

const toMysqlUtcString = (dateObj) => {
    if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) {
        return null;
    }
    return dateObj.toISOString().slice(0, 19).replace("T", " ");
};

const parseISTDateTimeInput = (dateStr, timeStr = "00:00") => {
    const cleanDate = String(dateStr || "").trim();
    if (!cleanDate) return null;

    const cleanTimeRaw = String(timeStr || "00:00").trim();
    const normalizedTime = /^\d{2}:\d{2}$/.test(cleanTimeRaw)
        ? `${cleanTimeRaw}:00`
        : /^\d{2}:\d{2}:\d{2}$/.test(cleanTimeRaw)
            ? cleanTimeRaw
            : null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || !normalizedTime) {
        return { error: "Invalid date or time format." };
    }

    const parsed = new Date(`${cleanDate}T${normalizedTime}+05:30`);
    if (Number.isNaN(parsed.getTime())) {
        return { error: "Invalid calendar date or time." };
    }

    const istCheck = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(parsed);

    const getPart = (type) => istCheck.find((p) => p.type === type)?.value || "";
    const formattedDate = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
    if (formattedDate !== cleanDate) {
        return { error: "Invalid calendar date." };
    }

    return {
        date: parsed,
        mysqlUtc: toMysqlUtcString(parsed)
    };
};

const generateAnnouncementCode = async (connection) => {
    const [rows] = await connection.query(
        `SELECT last_number
         FROM announcement_sequences
         WHERE seq_key = 'ANNOUNCEMENT_CODE'
         FOR UPDATE`
    );

    let nextNumber;
    if (rows.length === 0) {
        const [[maxRow]] = await connection.query(
            "SELECT COALESCE(MAX(id), 0) AS maxId FROM announcements"
        );
        nextNumber = Number(maxRow?.maxId || 0) + 1;
        await connection.query(
            `INSERT INTO announcement_sequences (seq_key, last_number)
             VALUES ('ANNOUNCEMENT_CODE', ?)`,
            [nextNumber]
        );
    } else {
        nextNumber = Number(rows[0].last_number || 0) + 1;
        await connection.query(
            `UPDATE announcement_sequences
             SET last_number = ?
             WHERE seq_key = 'ANNOUNCEMENT_CODE'`,
            [nextNumber]
        );
    }

    return `ANN-${String(nextNumber).padStart(3, "0")}`;
};

module.exports = {
    sanitizePlainText,
    toMysqlUtcString,
    parseISTDateTimeInput,
    generateAnnouncementCode
};

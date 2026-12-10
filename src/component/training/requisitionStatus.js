const requisitionStatusLabels = {
    CC: "Cancelled",
    PO: "Postponed",
    CW: "Withdrawn",
};

export const getRequisitionStatusLabel = (reqData) => {
    const statusCode = reqData?.statusCode || reqData?.status;
    return requisitionStatusLabels[String(statusCode || "").trim().toUpperCase()] || "";
};

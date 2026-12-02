import mongoose, { Schema } from "mongoose";

const schema = new Schema(
  {
    key: { type: String, default: "app", unique: true },
    allowNewRequestAfterFinal: { type: Boolean, default: false },
    allowDistrictAddApplicant: { type: Boolean, default: false },
    allowPasswordLogin: { type: Boolean, default: false },
    smsOnline: { type: Boolean, default: false },
    systemEnabled: { type: Schema.Types.Mixed, default: undefined },
    allowRequestSubmit: { type: Boolean, default: true },
    allowMultiMainCategory: { type: Boolean, default: false },
    maxMainCategories: { type: Number, default: 0 },
    allowRequestExcelExport: { type: Schema.Types.Mixed, default: undefined },
    allowReportLookup: { type: Schema.Types.Mixed, default: undefined },
    academicYears: { type: [String], default: undefined },
    activeAcademicYear: { type: String, default: "" },
    allowDistrictItOrgUnits: { type: Boolean, default: false },
    allowDistrictItUsers: { type: Boolean, default: false },
    allowRequestStatusEdit: { type: Schema.Types.Mixed, default: undefined },
    notifyRequestStatusSms: { type: Schema.Types.Mixed, default: undefined },
    services: { type: Array, default: undefined },
    careForm: { type: Schema.Types.Mixed, default: undefined },
    careHomeDistrict: { type: Schema.Types.Mixed, default: undefined },
    showManagerLoginTicket: { type: Boolean, default: true },
  },
  { timestamps: true },
);

delete mongoose.models.Setting;

export default mongoose.model("Setting", schema);

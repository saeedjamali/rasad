import mongoose, { Schema } from "mongoose";

const schema = new Schema(
  {
    personnelCode: { type: String, required: true, trim: true, index: true },
    mobile: { type: String, required: true, trim: true, index: true },
    schoolCode: { type: String, required: true, trim: true },
    schoolName: { type: String, default: "" },
    districtCode: { type: String, required: true, trim: true, index: true },
    districtName: { type: String, default: "" },
    firstName: { type: String, default: "" },
    lastName: { type: String, default: "" },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    smsOk: { type: Boolean, default: false },
    note: { type: String, default: "", maxlength: 500 },
  },
  { timestamps: true }
);

delete mongoose.models.ManagerTicket;

export default mongoose.model("ManagerTicket", schema);

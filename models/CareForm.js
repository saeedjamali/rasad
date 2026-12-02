import mongoose, { Schema } from "mongoose";

const rowSchema = new Schema(
  {
    grade: { type: String, default: "" },
    classTitle: { type: String, default: "" },
    major: { type: String, default: "" },
    level: { type: String, default: "" },
    girlCount: { type: Number, default: 0 },
    boyCount: { type: Number, default: 0 },
    careCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const schema = new Schema(
  {
    schoolCode: { type: String, required: true, index: true },
    schoolName: { type: String, default: "" },
    districtCode: { type: String, default: "", index: true },
    districtName: { type: String, default: "" },
    academicYear: { type: String, default: "" },
    dayKey: { type: String, required: true, index: true },
    shift: { type: String, enum: ["morning", "afternoon"], required: true },
    rows: { type: [rowSchema], default: [] },
    locked: { type: Boolean, default: false },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

schema.index({ schoolCode: 1, academicYear: 1, dayKey: 1, shift: 1 }, { unique: true });

delete mongoose.models.CareForm;

export default mongoose.model("CareForm", schema);

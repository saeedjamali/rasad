import mongoose, { Schema } from "mongoose";

const schema = new Schema(
  {
    scope: { type: String, enum: ["class", "school", "district"], required: true },
    dayKey: { type: String, required: true, index: true },
    shift: { type: String, default: "" },
    districtCode: { type: String, default: "", index: true },
    schoolCode: { type: String, default: "" },
    grade: { type: String, default: "" },
    classTitle: { type: String, default: "" },
    major: { type: String, default: "" },
    action: { type: String, enum: ["confirm", "reject", "request"], required: true },
    closedDays: { type: [String], default: [] },
    actorId: { type: Schema.Types.ObjectId, ref: "User" },
    actorRole: { type: String, default: "" },
  },
  { timestamps: true }
);

schema.index(
  { scope: 1, dayKey: 1, shift: 1, districtCode: 1, schoolCode: 1, grade: 1, classTitle: 1, major: 1 },
  { unique: true }
);

delete mongoose.models.CareDecision;

export default mongoose.model("CareDecision", schema);

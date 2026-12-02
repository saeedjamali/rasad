import mongoose, { Schema } from "mongoose";

const schema = new Schema(
  {
    provinceCode: { type: String, default: "", trim: true },
    provinceName: { type: String, default: "", trim: true },
    districtCode: { type: String, default: "", trim: true, index: true },
    districtName: { type: String, default: "", trim: true },
    schoolCode: { type: String, required: true, trim: true, index: true },
    schoolName: { type: String, default: "", trim: true },
    adminType: { type: String, default: "", trim: true },
    feature: { type: String, default: "", trim: true },
    nature: { type: String, default: "", trim: true },
    location: { type: String, default: "", trim: true },
    gender: { type: String, default: "", trim: true },
    yearPeriod: { type: String, default: "", trim: true },
    academicYear: { type: String, default: "", trim: true, index: true },
    major: { type: String, default: "", trim: true },
    classTitle: { type: String, default: "", trim: true },
    gradeList: { type: String, default: "", trim: true },
    gradeCount: { type: Number, default: 0 },
    grade: { type: String, default: "", trim: true },
    level: { type: String, default: "", trim: true },
    girlCount: { type: Number, default: 0 },
    boyCount: { type: Number, default: 0 },
    studentCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

schema.index({ schoolCode: 1, academicYear: 1, classTitle: 1, grade: 1, major: 1 });

delete mongoose.models.OrgUnit;

export default mongoose.model("OrgUnit", schema);

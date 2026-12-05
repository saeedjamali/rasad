import mongoose, { Schema } from "mongoose";

const schema = new Schema(
  {
    at: { type: Date, required: true, index: true },
    cpu: { type: Number, default: 0 },
    memoryUsed: { type: Number, default: 0 },
    memoryTotal: { type: Number, default: 0 },
    diskUsed: { type: Number, default: 0 },
    diskTotal: { type: Number, default: 0 },
    netIn: { type: Number, default: 0 },
    netOut: { type: Number, default: 0 },
  },
  { timestamps: false }
);

schema.index({ at: -1 });

delete mongoose.models.ServerMetric;

export default mongoose.model("ServerMetric", schema);

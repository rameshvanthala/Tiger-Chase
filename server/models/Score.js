const mongoose = require('mongoose');

const scoreSchema = new mongoose.Schema(
  {
    playerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 24,
      default: 'Adventurer',
    },
    score: {
      type: Number,
      required: true,
      min: 0,
    },
    distance: {
      type: Number,
      required: true,
      min: 0,
    },
    coins: {
      type: Number,
      default: 0,
      min: 0,
    },
    character: {
      type: String,
      default: 'aarav',
    },
    mode: {
      type: String,
      enum: ['offline', 'online', 'friends', 'survival'],
      default: 'online',
    },
  },
  { timestamps: true }
);

scoreSchema.index({ score: -1 });

module.exports = mongoose.model('Score', scoreSchema);

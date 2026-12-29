const mongoose = require('mongoose');
const { Schema } = mongoose;

const reviewSchema = new Schema({
    user: {
        type: Schema.Types.ObjectId,
        ref: 'User'
    },
    product: {
        type: Schema.Types.ObjectId,
        ref: 'Product'
    },
    rating: {
        type: Number,
        min: 1,
        max: 5
    },
    comment: {
        type: String
    },
    headline: {
        type: String,
        default: ""
    },
    images: [
        {
            url: {
                type: String
            }
        }
    ]
}, { timestamps: true });

reviewSchema.index({ product: 1 });

module.exports = mongoose.model('Review', reviewSchema);

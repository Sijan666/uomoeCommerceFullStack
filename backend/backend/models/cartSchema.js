const mongoose = require("mongoose");
const { Schema } = mongoose;

const cartSchema = new Schema({
    productId: {
        type: Schema.Types.ObjectId,
        ref : "Product"
    },
    quantity: {
        type: Number,
        default : 1
    },
    size: {
        type: String,
        default: "",
        trim: true
    },
    color: {
        type: String,
        default: "",
        trim: true
    },
    owner : {
        type : Schema.Types.ObjectId,
        ref : "User"
    }
})

cartSchema.index({ owner: 1, productId: 1, size: 1, color: 1 }, { unique: true })

module.exports = mongoose.model("Cart", cartSchema);
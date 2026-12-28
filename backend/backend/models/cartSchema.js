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
    owner : {
        type : Schema.Types.ObjectId,
        ref : "User"
    }
})

cartSchema.index({ owner: 1, productId: 1 })

module.exports = mongoose.model("Cart", cartSchema);
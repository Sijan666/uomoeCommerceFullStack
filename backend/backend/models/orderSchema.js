const mongoose = require('mongoose');
const { Schema } = mongoose;

const orderSchema = new Schema({
    tran_id: {
        type: String,
        required: true,
        unique: true
    },
    owner: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    amount: {
        type: Number,
        required: true
    },
    subtotal: {
        type: Number,
        default: 0
    },
    discount: {
        type: Number,
        default: 0
    },
    shippingCost: {
        type: Number,
        default: 0
    },
    tax: {
        type: Number,
        default: 0
    },
    coupon: {
        type: String
    },
    desc: {
        type: String
    },
    paymentMethod: {
        type: String,
        default: 'Credit / Debit Card'
    },
    fullName: {
        type: String,
        default: ''
    },
    email: {
        type: String,
        default: ''
    },
    phone: {
        type: String,
        default: ''
    },
    shippingAddress: {
        street: { type: String, default: '' },
        apartment: { type: String, default: '' },
        city: { type: String, default: '' },
        postalCode: { type: String, default: '' },
        country: { type: String, default: '' }
    },
    products: {
        type: Array,
        default: []
    },
    status: {
        type: String,
        enum: [
            'pending',
            'paid',
            'failed',
            'cancelled',
            'Pending',
            'Processing',
            'Shipped',
            'Delivered',
            'Cancelled'
        ],
        default: 'pending'
    },
    stockAdjusted: {
        type: Boolean,
        default: false
    },
    couponRedeemed: {
        type: Boolean,
        default: false
    }
}, { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);

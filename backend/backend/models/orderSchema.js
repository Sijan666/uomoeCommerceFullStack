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
    paymentStatus: {
        type: String,
        enum: [
            'pending',
            'verification_pending',
            'paid',
            'failed',
            'cancelled',
            'refunded'
        ],
        default: 'pending'
    },
    orderStatus: {
        type: String,
        enum: [
            'pending',
            'confirmed',
            'processing',
            'shipped',
            'delivered',
            'cancelled',
            'failed'
        ],
        default: 'pending'
    },
    trxId: {
        type: String,
        default: ''
    },
    senderNumber: {
        type: String,
        default: ''
    },
    demoPayment: {
        type: Boolean,
        default: false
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
            'verifying',
            'paid',
            'failed',
            'cancelled',
            'processing',
            'shipped',
            'delivered',
            'refund_required',
            'payment_review',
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
    },
    retryInProgress: {
        type: Boolean,
        default: false
    }
}, { timestamps: true }
);

orderSchema.index({ owner: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);

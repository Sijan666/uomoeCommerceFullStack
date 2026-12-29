const Newsletter = require('../models/newsletterSchema')
const { parsePagination, buildPaginationMeta } = require('../utils/pagination')

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// user/public: subscribe to newsletter
const subscribeNewsletter = async (req, res) => {
    try {
        const email = String(req.body.email || "").trim().toLowerCase()

        if (!email || !emailRegex.test(email)) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid email address"
            })
        }

        const existingSubscriber = await Newsletter.findOne({ email })

        if (existingSubscriber) {
            if (existingSubscriber.status !== "subscribed") {
                existingSubscriber.status = "subscribed"
                await existingSubscriber.save()
            }

            return res.status(200).json({
                success: true,
                message: "You are already subscribed to the newsletter",
                data: existingSubscriber
            })
        }

        const subscriber = await new Newsletter({ email }).save()

        return res.status(201).json({
            success: true,
            message: "Subscribed to newsletter successfully",
            data: subscriber
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: list newsletter subscribers
const getNewsletterSubscribers = async (req, res) => {
    try {
        const { status } = req.query
        const filter = {}

        if (status) {
            if (!["subscribed", "unsubscribed"].includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Newsletter status must be 'subscribed' or 'unsubscribed'"
                })
            }
            filter.status = status
        }

        const { page, limit, skip } = parsePagination(req.query)
        const [total, subscribers] = await Promise.all([
            Newsletter.countDocuments(filter),
            Newsletter.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
        ])

        return res.status(200).json({
            success: true,
            message: "Newsletter subscribers fetched successfully",
            count: subscribers.length,
            ...buildPaginationMeta(total, page, limit),
            data: subscribers
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

module.exports = { subscribeNewsletter, getNewsletterSubscribers }

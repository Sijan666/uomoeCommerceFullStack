const express = require("express")
const { updateprofileController } = require("../controllers/userController")
const { getSingleProduct, allproducts, ratingController, updateReviewController, getProductReviews } = require("../controllers/productController")
const { ownerwisecategory, categorywisesubcategory, allsubCategories, allCategories } = require("../controllers/vendorController")
const { createCart, increDecre, getCart, removeCartItem, clearCart } = require("../controllers/cartController")
const { paymentController, paymentVerifyController, reOrderController, retryPaymentController, demoPaymentController } = require("../controllers/paymentController")
const { addToWishlistController, removeFromWishlistController, getWishlistController } = require("../controllers/wishlistController")
const { validateCoupon } = require("../controllers/couponController")
const { getUserOrders, getUserOrderById, cancelUserOrder } = require("../controllers/orderController")
const { subscribeNewsletter } = require("../controllers/newsletterController")
const { getPublicStoreSettings } = require("../controllers/settingsController")
const { getBoutiques, createContactInquiry, createAppointment } = require("../controllers/clientServiceController")
const { userMiddleware, optionalAuth } = require("../middlewares/roleMiddleware")
const { publicWriteLimiter } = require("../middlewares/rateLimiter")
const upload = require("../utils/storage")
const router = express.Router()

/**
 * @swagger
 * tags:
 *   name: User
 *   description: user panel routes
 */

/**
 * @swagger
 * /api/v1/user/updateprofile:
 *   post:
 *     summary: update user profile
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fullName:
 *                 type: string
 *     responses:
 *       200:
 *         description: success
 */
router.post("/updateprofile", userMiddleware, updateprofileController)

/**
 * @swagger
 * /api/v1/user/allproducts:
 *   get:
 *     summary: get all products
 *     tags: [User]
 *     responses:
 *       200:
 *         description: success
 */
router.get('/allproducts', optionalAuth, allproducts)

/**
 * @swagger
 * /api/v1/user/single/product/{slug}:
 *   get:
 *     summary: get single product by slug
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: success
 */
router.get("/single/product/:slug" , optionalAuth, getSingleProduct)

/**
 * @swagger
 * /api/v1/user/products/{id}/reviews:
 *   get:
 *     summary: get reviews and rating summary for a product
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: reviews fetched successfully
 */
router.get("/products/:id/reviews", getProductReviews)

/**
 * @swagger
 * /api/v1/user/store-settings:
 *   get:
 *     summary: get public store settings
 *     tags: [User]
 *     responses:
 *       200:
 *         description: store settings fetched successfully
 */
router.get("/store-settings", getPublicStoreSettings)

/**
 * @swagger
 * /api/v1/user/newsletter:
 *   post:
 *     summary: subscribe to newsletter
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *     responses:
 *       201:
 *         description: subscribed successfully
 */
router.post("/newsletter", publicWriteLimiter, subscribeNewsletter)

router.get("/boutiques", getBoutiques)
router.post("/contact-inquiries", publicWriteLimiter, createContactInquiry)
router.post("/appointments", publicWriteLimiter, createAppointment)

/**
 * @swagger
 * /api/v1/user/allcategories:
 *   get:
 *     summary: get all categories
 *     tags: [User]
 *     responses:
 *       200:
 *         description: success
 */
router.get("/allcategories", allCategories)

/**
 * @swagger
 * /api/v1/user/allsubcategories:
 *   get:
 *     summary: get all subcategories
 *     tags: [User]
 *     responses:
 *       200:
 *         description: success
 */
router.get("/allsubcategories", allsubCategories)

/**
 * @swagger
 * /api/v1/user/category/{id}/subcategory:
 *   get:
 *     summary: get subcategories by category id
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: success
 */
router.get('/category/:id/subcategory', categorywisesubcategory)

/**
 * @swagger
 * /api/v1/user/user/{id}/category:
 *   get:
 *     summary: get categories by owner id
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: success
 */
router.get('/user/:id/category', ownerwisecategory)

/**
 * @swagger
 * /api/v1/user/create/cart:
 *   post:
 *     summary: add product to cart
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               productId:
 *                 type: string
 *               quantity:
 *                 type: number
 *               owner:
 *                 type: string
 *     responses:
 *       201:
 *         description: product added to cart successfully
 */
router.post('/create/cart' , userMiddleware, createCart)

/**
 * @swagger
 * /api/v1/user/cart/incredecre:
 *   post:
 *     summary: increment or decrement cart item quantity
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               cartId:
 *                 type: string
 *               quantity:
 *                 type: number
 *               type:
 *                 type: string
 *                 enum: [plus, minus]
 *     responses:
 *       200:
 *         description: cart updated successfully
 */
router.post('/cart/incredecre' , userMiddleware, increDecre)

/**
 * @swagger
 * /api/v1/user/get/cart/{owner}:
 *   get:
 *     summary: get user cart by owner id
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: owner
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: cart fetched successfully
 */
router.get('/get/cart/:owner', userMiddleware, getCart)

/**
 * @swagger
 * /api/v1/user/coupon/validate:
 *   post:
 *     summary: validate and apply a coupon to the current cart
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               code:
 *                 type: string
 *     responses:
 *       200:
 *         description: coupon applied successfully
 *       400:
 *         description: invalid or inactive coupon
 */
router.post('/coupon/validate', userMiddleware, validateCoupon)

/**
 * @swagger
 * /api/v1/user/cart/clear:
 *   delete:
 *     summary: clear the current user's cart
 *     tags: [User]
 *     responses:
 *       200:
 *         description: cart cleared successfully
 */
router.delete('/cart/clear', userMiddleware, clearCart)

/**
 * @swagger
 * /api/v1/user/cart/{cartId}:
 *   delete:
 *     summary: remove an item from the current user's cart
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: cartId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: cart item removed successfully
 */
router.delete('/cart/:cartId', userMiddleware, removeCartItem)

/**
 * @swagger
 * /api/v1/user/payment:
 *   post:
 *     summary: initiate payment
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               desc:
 *                 type: string
 *               cus_name:
 *                 type: string
 *               cus_email:
 *                 type: string
 *               cus_add1:
 *                 type: string
 *               cus_city:
 *                 type: string
 *               cus_state:
 *                 type: string
 *               cus_postcode:
 *                 type: string
 *               cus_phone:
 *                 type: string
 *               owner:
 *                 type: string
 *               coupon:
 *                 type: string
 *     responses:
 *       200:
 *         description: payment initiation response
 */
router.post('/payment' , userMiddleware, paymentController)

/**
 * @swagger
 * /api/v1/user/payment/verify/{tran_id}/{owner}:
 *   get:
 *     summary: verify payment transaction
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: tran_id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: owner
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: payment verification result
 */
router.get('/payment/verify/:tran_id/:owner', userMiddleware, paymentVerifyController)
router.post('/payment/demo/:tranId', userMiddleware, demoPaymentController)

/**
 * @swagger
 * /api/v1/user/orders:
 *   get:
 *     summary: get all orders for the logged in user
 *     tags: [User]
 *     responses:
 *       200:
 *         description: orders fetched successfully
 */
router.get('/orders', userMiddleware, getUserOrders)

/**
 * @swagger
 * /api/v1/user/orders/{id}:
 *   get:
 *     summary: get a single order for the logged in user
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: order fetched successfully
 */
router.get('/orders/:id', userMiddleware, getUserOrderById)

/**
 * @swagger
 * /api/v1/user/orders/{id}/cancel:
 *   patch:
 *     summary: cancel a pending or paid order
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: order cancelled successfully
 */
router.patch('/orders/:id/cancel', userMiddleware, cancelUserOrder)

/**
 * @swagger
 * /api/v1/user/reorder:
 *   post:
 *     summary: reorder a previous order
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               orderId:
 *                 type: string
 *     responses:
 *       200:
 *         description: reorder processed
 *       400:
 *         description: invalid data
 *       404:
 *         description: order not found
 */
router.post('/reorder', userMiddleware, reOrderController)

/**
 * @swagger
 * /api/v1/user/rating:
 *   post:
 *     summary: submit a product rating/review
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               productId:
 *                 type: string
 *               rating:
 *                 type: number
 *               comment:
 *                 type: string
 *               image:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *     responses:
 *       201:
 *         description: review submitted
 *       400:
 *         description: not eligible or invalid rating
 *       404:
 *         description: product not found
 */
router.post('/rating', userMiddleware, upload.array("image"), ratingController)

/**
 * @swagger
 * /api/v1/user/rating/{id}:
 *   patch:
 *     summary: update a review
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               rating:
 *                 type: number
 *               comment:
 *                 type: string
 *               deleteImage:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Single value or array of image indices/filenames to delete
 *               image:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *     responses:
 *       200:
 *         description: review updated
 *       400:
 *         description: invalid rating
 *       403:
 *         description: not authorized
 *       404:
 *         description: review not found
 */
router.patch('/rating/:id', userMiddleware, upload.array("image"), updateReviewController)

/**
 * @swagger
 * /api/v1/user/retry-payment/{orderId}:
 *   post:
 *     summary: retry payment for a failed or pending order
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               desc:
 *                 type: string
 *               cus_name:
 *                 type: string
 *               cus_email:
 *                 type: string
 *               cus_add1:
 *                 type: string
 *               cus_add2:
 *                 type: string
 *               cus_city:
 *                 type: string
 *               cus_state:
 *                 type: string
 *               cus_postcode:
 *                 type: string
 *               cus_phone:
 *                 type: string
 *     responses:
 *       200:
 *         description: payment retry initiated
 *       400:
 *         description: order cannot be retried
 *       403:
 *         description: not authorized
 *       404:
 *         description: order not found
 */
router.post('/retry-payment/:orderId', userMiddleware, retryPaymentController)

/**
 * @swagger
 * /api/v1/user/wishlist:
 *   post:
 *     summary: add product to wishlist
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               productId:
 *                 type: string
 *     responses:
 *       200:
 *         description: product added to wishlist
 *       400:
 *         description: product id missing
 *       404:
 *         description: product not found
 *   get:
 *     summary: get user wishlist
 *     tags: [User]
 *     responses:
 *       200:
 *         description: wishlist fetched successfully
 */
router.post('/wishlist', userMiddleware, addToWishlistController)
router.get('/wishlist', userMiddleware, getWishlistController)

/**
 * @swagger
 * /api/v1/user/wishlist/{productId}:
 *   delete:
 *     summary: remove product from wishlist
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: productId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: product removed from wishlist
 *       400:
 *         description: product id missing
 *       404:
 *         description: wishlist not found
 */
router.delete('/wishlist/:productId', userMiddleware, removeFromWishlistController)

module.exports = router
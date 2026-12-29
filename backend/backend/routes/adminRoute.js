const express = require("express");
const { alluserController, registeredUsersController, deleteUserController, singleUserController, activeUserController, deactiveUserController, updateUserController, updateCategory, deleteCategory, categoryStatus, createCategoryController, allCategoriesController, allSubCategoriesController, createSubCategoryController, updateSubCategoryController, subCategoryStatusController, deleteSubCategoryController } = require("../controllers/adminController");
const { getAllReviewsController, deleteReviewController, exportProductsController } = require("../controllers/productController");
const { createCoupon, getAllCoupons, updateCoupon, deleteCoupon, updateCouponStatus } = require("../controllers/couponController");
const { getAllOrders, updateOrderStatus } = require("../controllers/orderController");
const { getAnalyticsController, getLowStockProducts } = require("../controllers/analyticsController");
const { getStoreSettings, updateStoreSettings } = require("../controllers/settingsController");
const { getNewsletterSubscribers } = require("../controllers/newsletterController");
const { getContactInquiries, getAppointments } = require("../controllers/clientServiceController");
const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Admin
 *   description: admin control routes
 */

/**
 * @swagger
 * /api/v1/admin/alluser:
 *   get:
 *     summary: get all users
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: success
 */
router.get("/alluser", alluserController);

/**
 * @swagger
 * /api/v1/admin/users:
 *   get:
 *     summary: get all registered accounts
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: success
 */
router.get("/users", registeredUsersController);

/**
 * @swagger
 * /api/v1/admin/deleteuser/{id}:
 *   delete:
 *     summary: delete a user
 *     tags: [Admin]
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
router.delete("/deleteuser/:id", deleteUserController);

/**
 * @swagger
 * /api/v1/admin/singleuser/{id}:
 *   get:
 *     summary: get single user
 *     tags: [Admin]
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
router.get("/singleuser/:id", singleUserController);

/**
 * @swagger
 * /api/v1/admin/activeuser:
 *   get:
 *     summary: get all active users
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: success
 */
router.get("/activeuser", activeUserController);

/**
 * @swagger
 * /api/v1/admin/deactiveuser:
 *   get:
 *     summary: get all deactive users
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: success
 */
router.get("/deactiveuser", deactiveUserController);

/**
 * @swagger
 * /api/v1/admin/updateuser/{id}:
 *   post:
 *     summary: update a user
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               role:
 *                 type: string
 *               status:
 *                 type: string
 *     responses:
 *       200:
 *         description: success
 */
router.post("/updateuser/:id", updateUserController);

/**
 * @swagger
 * /api/v1/admin/updatecategory/{id}:
 *   post:
 *     summary: update a category
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               status:
 *                 type: string
 *     responses:
 *       200:
 *         description: success
 */
router.post("/updatecategory/:id", updateCategory);

/**
 * @swagger
 * /api/v1/admin/deletecategory/{id}:
 *   delete:
 *     summary: delete a category
 *     tags: [Admin]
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
router.delete("/deletecategory/:id", deleteCategory);

/**
 * @swagger
 * /api/v1/admin/categorystatus/{id}:
 *   patch:
 *     summary: update category status
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 description: The new status of the category
 *     responses:
 *       200:
 *         description: success
 */
router.patch("/categorystatus/:id", categoryStatus);

/**
 * @swagger
 * /api/v1/admin/createcategory:
 *   post:
 *     summary: create a new category
 *     tags: [Admin]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [active, deactive, rejected]
 *     responses:
 *       201:
 *         description: category created successfully
 */
router.post("/createcategory", createCategoryController);
router.get("/categories", allCategoriesController);
router.get("/subcategories", allSubCategoriesController);
router.post("/createsubcategory", createSubCategoryController);
router.post("/updatesubcategory/:id", updateSubCategoryController);
router.patch("/subcategorystatus/:id", subCategoryStatusController);
router.delete("/deletesubcategory/:id", deleteSubCategoryController);

/**
 * @swagger
 * /api/v1/admin/reviews:
 *   get:
 *     summary: list all reviews
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: reviews fetched successfully
 */
router.get("/reviews", getAllReviewsController);

/**
 * @swagger
 * /api/v1/admin/review/{id}:
 *   delete:
 *     summary: delete a review
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: review deleted successfully
 */
router.delete("/review/:id", deleteReviewController);

/**
 * @swagger
 * /api/v1/admin/coupons:
 *   get:
 *     summary: list all coupons
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: coupons fetched successfully
 *   post:
 *     summary: create a coupon
 *     tags: [Admin]
 *     responses:
 *       201:
 *         description: coupon created successfully
 */
router.get("/coupons", getAllCoupons);
router.post("/coupons", createCoupon);

/**
 * @swagger
 * /api/v1/admin/coupons/{id}:
 *   patch:
 *     summary: update a coupon
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: coupon updated successfully
 *   delete:
 *     summary: delete a coupon
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: coupon deleted successfully
 */
router.patch("/coupons/:id", updateCoupon);
router.delete("/coupons/:id", deleteCoupon);

/**
 * @swagger
 * /api/v1/admin/coupons/{id}/status:
 *   patch:
 *     summary: activate or deactivate a coupon
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [active, deactive]
 *     responses:
 *       200:
 *         description: coupon status updated successfully
 */
router.patch("/coupons/:id/status", updateCouponStatus);

/**
 * @swagger
 * /api/v1/admin/orders:
 *   get:
 *     summary: list all orders
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: orders fetched successfully
 */
router.get("/orders", getAllOrders);

/**
 * @swagger
 * /api/v1/admin/orders/{id}/status:
 *   patch:
 *     summary: update an order status
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *     responses:
 *       200:
 *         description: order status updated successfully
 */
router.patch("/orders/:id/status", updateOrderStatus);

/**
 * @swagger
 * /api/v1/admin/analytics:
 *   get:
 *     summary: get dashboard analytics summary
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: analytics fetched successfully
 */
router.get("/analytics", getAnalyticsController);

/**
 * @swagger
 * /api/v1/admin/inventory/low-stock:
 *   get:
 *     summary: list low stock products
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: low stock products fetched successfully
 */
router.get("/inventory/low-stock", getLowStockProducts);

/**
 * @swagger
 * /api/v1/admin/settings:
 *   get:
 *     summary: get store settings
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: store settings fetched successfully
 *   patch:
 *     summary: update store settings
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: store settings updated successfully
 */
router.get("/settings", getStoreSettings);
router.patch("/settings", updateStoreSettings);

/**
 * @swagger
 * /api/v1/admin/newsletter:
 *   get:
 *     summary: list newsletter subscribers
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: newsletter subscribers fetched successfully
 */
router.get("/newsletter", getNewsletterSubscribers);

router.get("/contact-inquiries", getContactInquiries);
router.get("/appointments", getAppointments);

router.get("/products/export", exportProductsController);

module.exports = router;
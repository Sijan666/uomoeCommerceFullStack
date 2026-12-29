const mongoose = require('mongoose')
const Product = require('../models/productSchema')
const Categories = require('../models/categorySchema')
const SubCategory = require('../models/subCategorySchema')
const Cart = require('../models/cartSchema')
const Order = require('../models/orderSchema')
const Review = require('../models/reviewSchema')
const ExcelJS = require('exceljs')
const {readSheet} = require('read-excel-file/node')
const schema = require('../utils/bulkSchema');
const { recalculateProductRating } = require('../utils/reviewRating')
const { isDiscountActive } = require('../utils/cartPricing')
const { parsePagination, buildPaginationMeta } = require('../utils/pagination')

const PUBLIC_OWNER_SELECT = "fullName"

const getViewer = (req) => {
    if (!req.user || !req.user._id) return null
    return { _id: req.user._id, role: req.user.role }
}

const buildVisibilityFilter = (req) => {
    const viewer = getViewer(req)
    if (viewer && viewer.role === "admin") return null
    if (viewer) {
        return { $or: [{ status: "approved" }, { owner: viewer._id }] }
    }
    return { status: "approved" }
}

const withVisibility = (filter, req) => {
    const visibility = buildVisibilityFilter(req)
    if (!visibility) return filter || {}
    if (!filter || !Object.keys(filter).length) return visibility
    return { $and: [filter, visibility] }
}

const sanitizeProductForResponse = (product) => {
    if (!product) return product
    const plain = typeof product.toObject === "function" ? product.toObject() : product
    if (plain.discountType && !isDiscountActive(plain)) {
        return { ...plain, discountPrice: 0 }
    }
    return plain
}

const populateProductRelations = (query) =>
    query
        .populate("category")
        .populate("subCategory")
        .populate("owner", PUBLIC_OWNER_SELECT)

// remove selected images by index or filename (single value or array)
const removeSelectedImages = (images, deleteImage) => {
    const deleteValues = Array.isArray(deleteImage) ? deleteImage : [deleteImage];
    const indexesToDelete = new Set();

    deleteValues.forEach((value) => {
        const stringValue = String(value).trim();
        if (stringValue === "") return;

        if (/^\d+$/.test(stringValue)) {
            const index = Number(stringValue);
            if (index >= 0 && index < images.length) {
                indexesToDelete.add(index);
            }
            return;
        }

        images.forEach((image, index) => {
            if (!image.url) return;
            const fileName = image.url.split(/[\\/]/).pop();
            if (image.url === stringValue || fileName === stringValue || image.url.endsWith(stringValue)) {
                indexesToDelete.add(index);
            }
        });
    });

    Array.from(indexesToDelete)
        .sort((a, b) => b - a)
        .forEach((index) => {
            images.splice(index, 1);
        });

    return images;
}


// upload bulk product
const bulkProductUpload = async (req, res) => {
    try {
        const { objects, errors } = await readSheet(req.file.path, { schema });
        
        if (errors) {
            return res.status(400).json({ 
                success: false, 
                message: "Excel format error! Please check your file.", 
                errors: errors 
            });
        }

        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }

        const isAdmin = req.user.role === "admin"

        const products = objects.map((product) => { 
            return {
                ...product,
                slug : product.slug ? product.slug : product.title.toLowerCase().split(" ").join("-"),
                sku : product.sku ? product.sku : `eco-${product.title.substring(0,4)}-${Date.now()}`,
                status: isAdmin && product.status ? product.status : "pending",
                owner: isAdmin && product.owner ? product.owner : req.user._id,
                images: [
                    {
                        url: product.images,
                        isMain: false
                    }
                ]
            };
        });

        console.log(products);

        await Product.insertMany(products);

        return res.status(201).json({
            success : true,
            message : "All products uploaded successfully"
        });
    } catch (error) {
        console.error("Bulk Upload Error:", error);
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        });
    }
}


// create product
const createproduct = async (req,res) => {
    try {
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }

        let {title, brand, description, shortDescription, price, discountPrice, discountType, discountDate, category, subCategory, isMain, owner, stock, sizes, colors, tags, status, thumbnail} = req.body
        const isAdmin = req.user.role === "admin"
        owner = isAdmin && owner && mongoose.isValidObjectId(owner) ? owner : req.user._id

        const allowedStatuses = ["pending", "approved", "rejected"]
        let productStatus
        if (isAdmin) {
            productStatus = status || "pending"
            if (!allowedStatuses.includes(productStatus)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product status"
                });
            }
        } else {
            productStatus = "pending"
        }

        const normalizeList = (value, fallback = []) => {
            if (Array.isArray(value)) {
                return value.map((entry) => String(entry).trim()).filter(Boolean)
            }
            if (typeof value === "string") {
                return value.split(",").map((entry) => entry.trim()).filter(Boolean)
            }
            return fallback
        }
        
        if (!title || !description || !shortDescription || !price || discountPrice === undefined || discountPrice === "" || !category || !subCategory) {
            return res.status(400).json({
                success: false,
                message: "Please fill all the field"
            });
        }

        if (discountPrice && discountType) {
            if (discountType == "percent") {
                let afterDiscount = (price * discountPrice) / 100
                if (afterDiscount >= price ) {
                    return res.status(400).json({
                        success : false,
                        message : "Discount price can't be higher than original price"
                    })
                }
            }else{
                if (discountPrice >= price ) {
                    return res.status(400).json({
                        success : false,
                        message : "Discount price can't be higher than original price"
                    })
                }
            }
        }

        if (discountDate) {
            const inputDate = new Date(discountDate);
            if (Number.isNaN(inputDate.getTime())) {
                return res.status(400).json({
                    success: false,
                    message: "Discount date must be valid"
                });
            }
            const today = new Date();
            inputDate.setHours(0, 0, 0, 0);
            today.setHours(0, 0, 0, 0);
            if (inputDate < today) {
                return res.status(400).json({
                    success: false,
                    message: "Discount date cannot be in the past"
                });
            }
        }

        let images = []

        req.files?.map((item,index) => {
            images.push({
                url : item.path,
                isMain : index == isMain ? true : false
            })
        })

        const thumbnailUrl = String(thumbnail || "").trim()

        if (!images.length && thumbnailUrl) {
            images.push({
                url: thumbnailUrl,
                isMain: true
            })
        }

        if (price <= 0) {
            return res.status(400).json({
                success: false,
                message: "Price must be greater than zero."
            })
        }

        if (discountPrice < 0) {
            return res.status(400).json({
                success: false,
                message: "Discount cannot be negative."
            })
        }

        if (stock < 0) {
            return res.status(400).json({
                success: false,
                message: "Stock cannot be negative."
            })
        }

        let slug = title.toLowerCase().split(" ").join("-");

        let existingProductSlug = await Product.findOne({slug})
        if (existingProductSlug) {
            return res.status(400).json({
                success: false,
                message: "Slug is already exist"
            })
        }

        let sku = `eco-${Date.now()}`

        let existingSku = await Product.findOne({sku})
        if (existingSku) {
            return res.status(400).json({
                success: false,
                message: "Sku is already exist"
            })
        }

        let product = await new Product({
            title,
            brand,
            description,
            shortDescription,
            price,
            discountPrice,
            discountType,
            discountDate,
            stock,
            sizes: normalizeList(sizes, ["S", "M", "L", "XL"]),
            colors: normalizeList(colors, ["Black", "White", "Blue"]),
            tags: normalizeList(tags),
            status: productStatus,
            category,
            subCategory,
            slug,
            sku,
            images,
            owner
        }).save()

        res.status(201).json({
            success : true,
            message : "Product Created Successfully",
            product : product
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: `Internal server error : ${error.message}`
        })
    }
}


const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// all products
const allproducts = async (req, res) => {
    try {
        const {
            search,
            q,
            category,
            subCategory,
            brand,
            minPrice,
            maxPrice,
            minRating,
            inStock,
            minStock,
            sortBy = "createdAt",
            sortOrder = "desc",
        } = req.query

        const { page, limit, skip } = parsePagination(req.query, {
            defaultLimit: 100,
            maxLimit: 100
        })

        const keyword = String(search || q || "").trim()
        const filter = {}

        if (keyword) {
            const regex = new RegExp(escapeRegex(keyword), "i")
            filter.$or = [
                { title: regex },
                { description: regex },
                { shortDescription: regex },
                { brand: regex },
                { sku: regex },
            ]
        }

        if (category) {
            if (mongoose.isValidObjectId(category)) {
                filter.category = category
            } else {
                const foundCategory = await Categories.findOne({ name: String(category).trim().toLowerCase() })
                if (!foundCategory) {
                    return res.status(200).json({
                        success: true,
                        message: "All products fetched successfully",
                        count: 0,
                        total: 0,
                        page,
                        limit,
                        totalPages: 0,
                        product: [],
                        products: [],
                    })
                }
                filter.category = foundCategory._id
            }
        }

        if (subCategory) {
            if (mongoose.isValidObjectId(subCategory)) {
                filter.subCategory = subCategory
            } else {
                const foundSubCategory = await SubCategory.findOne({ name: String(subCategory).trim().toLowerCase() })
                if (!foundSubCategory) {
                    return res.status(200).json({
                        success: true,
                        message: "All products fetched successfully",
                        count: 0,
                        total: 0,
                        page,
                        limit,
                        totalPages: 0,
                        product: [],
                        products: [],
                    })
                }
                filter.subCategory = foundSubCategory._id
            }
        }

        if (brand) {
            filter.brand = new RegExp(`^${escapeRegex(String(brand).trim())}$`, "i")
        }

        if (minPrice !== undefined || maxPrice !== undefined) {
            filter.price = {}
            if (minPrice !== undefined && minPrice !== "" && !Number.isNaN(Number(minPrice))) {
                filter.price.$gte = Number(minPrice)
            }
            if (maxPrice !== undefined && maxPrice !== "" && !Number.isNaN(Number(maxPrice))) {
                filter.price.$lte = Number(maxPrice)
            }
            if (!Object.keys(filter.price).length) delete filter.price
        }

        if (minRating !== undefined && minRating !== "" && !Number.isNaN(Number(minRating))) {
            filter.rating = { $gte: Number(minRating) }
        }

        if (minStock !== undefined && minStock !== "" && !Number.isNaN(Number(minStock))) {
            filter.stock = { ...(filter.stock || {}), $gte: Number(minStock) }
        }

        if (String(inStock).toLowerCase() === "true") {
            filter.stock = { ...(filter.stock || {}), $gt: 0 }
        }

        const catalogFilter = withVisibility(filter, req)
        const allowedSortFields = ["price", "rating", "numReviews", "stock", "title", "createdAt"]
        const sortField = allowedSortFields.includes(sortBy) ? sortBy : "createdAt"
        const direction = String(sortOrder).toLowerCase() === "asc" ? 1 : -1
        const sort = { [sortField]: direction, _id: direction }

        const [total, allProducts] = await Promise.all([
            Product.countDocuments(catalogFilter),
            populateProductRelations(
                Product.find(catalogFilter).sort(sort).skip(skip).limit(limit)
            ).lean()
        ])

        const pagination = buildPaginationMeta(total, page, limit)
        const safeProducts = allProducts.map(sanitizeProductForResponse)

        return res.status(200).json({
            success: true,
            message: "All products fetched successfully",
            count: safeProducts.length,
            ...pagination,
            product: safeProducts,
            products: safeProducts,
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }
}


// delete product
const deleteProduct = async (req, res) => {
    try {
        const { id } = req.params;

        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }

        const existingProduct = await Product.findById(id);

        if (!existingProduct) {
            return res.status(404).json({
                success: false,
                message: "Product not found!"
            });
        }

        const isAdmin = req.user.role === "admin";
        if (!isAdmin && String(existingProduct.owner) !== String(req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to delete this product"
            });
        }

        const existingInCart = await Cart.findOne({ productId: id });

        if (existingInCart) {
            return res.status(400).json({
                success: false,
                message: "Cannot delete product because it is currently in a user's cart"
            });
        }

        const deletedProduct = await Product.findByIdAndDelete(id);

        if (!deletedProduct) {
            return res.status(404).json({
                success: false,
                message: "Product not found!"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Product deleted successfully",
            data: deletedProduct
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// category wise products
const categoryWiseProducts = async (req, res) => {
    try {
        const { id } = req.params;

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid Data"
            });
        }

        const filter = withVisibility({ category: id }, req)
        const { page, limit, skip } = parsePagination(req.query)
        const [total, products] = await Promise.all([
            Product.countDocuments(filter),
            populateProductRelations(
                Product.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit)
            ).lean()
        ])

        if (!total) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const safeProducts = products.map(sanitizeProductForResponse)

        return res.status(200).json({
            success: true,
            message: "Category wise products fetched successfully",
            count: safeProducts.length,
            ...buildPaginationMeta(total, page, limit),
            product: safeProducts
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// sub category wise products
const subCategoryWiseProducts = async (req, res) => {
    try {
        const { id } = req.params;

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid Data"
            });
        }

        const filter = withVisibility({ subCategory: id }, req)
        const { page, limit, skip } = parsePagination(req.query)
        const [total, products] = await Promise.all([
            Product.countDocuments(filter),
            Product.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
        ])

        if (!total) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const safeProducts = products.map(sanitizeProductForResponse)

        return res.status(200).json({
            success: true,
            message: "Sub Category wise products fetched successfully",
            count: safeProducts.length,
            ...buildPaginationMeta(total, page, limit),
            product: safeProducts
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// owner wise products
const ownerWiseProducts = async (req, res) => {
    try {
        const { id } = req.params;

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid Data"
            });
        }

        const filter = withVisibility({ owner: id }, req)
        const { page, limit, skip } = parsePagination(req.query)
        const [total, products] = await Promise.all([
            Product.countDocuments(filter),
            Product.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
        ])

        if (!total) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const safeProducts = products.map(sanitizeProductForResponse)

        return res.status(200).json({
            success: true,
            message: "Owner wise products fetched successfully",
            count: safeProducts.length,
            ...buildPaginationMeta(total, page, limit),
            product: safeProducts
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// update product
const updateProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const { price, discountPrice, discountType } = req.body;

        if (req.body.sku || req.body.slug) {
            return res.status(400).json({
                success: false,
                message: "Update of SKU or Slug is not allowed",
            });
        }

        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized",
            });
        }

        const existingProduct = await Product.findOne({ _id: id });

        if (!existingProduct) {
            return res.status(404).json({
                success: false,
                message: "Product does not exist.",
            });
        }

        const isAdmin = req.user.role === "admin";
        if (!isAdmin && String(existingProduct.owner) !== String(req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to update this product",
            });
        }

        let currentPrice = price || existingProduct.price;

        let currentType = discountType || existingProduct.discountType;

        if (discountType && discountType !== "percent" && discountType !== "fixed") {
            return res.status(400).json({
                success: false,
                message: "Discount type must be 'percent' or 'fixed'"
            });
        }

        if (discountPrice !== undefined && discountPrice !== "") {
            if (discountPrice < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Discount cannot be negative."
                });
            }

            if (currentType === "percent") {
                if (discountPrice >= 100) {
                    return res.status(400).json({
                        success: false,
                        message: "Discount percentage can't be 100 or more"
                    });
                }
            } else {
                if (discountPrice >= currentPrice) {
                    return res.status(400).json({
                        success: false,
                        message: "Discount price can't be higher than or equal to price"
                    });
                }
            }
        }

        const images = [...existingProduct.images];

        if (req.body.status !== undefined && !["pending", "approved", "rejected"].includes(req.body.status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product status"
            });
        }

        if (req.files) {
            req.files.map((item) => {
                images.push({
                    url: item.path,
                    isMain: false,
                });
            });
        }

        const thumbnailUrl = String(req.body.thumbnail || "").trim()
        const hasThumbnail = images.some((image) => image.url === thumbnailUrl)

        if (thumbnailUrl && !hasThumbnail) {
            const hasMain = images.some((image) => image.isMain)
            images.unshift({
                url: thumbnailUrl,
                isMain: !hasMain
            })
        }

        existingProduct.images = images;

        if (typeof req.body.sizes === "string") {
            req.body.sizes = req.body.sizes.split(",").map((entry) => entry.trim()).filter(Boolean)
        }
        if (typeof req.body.colors === "string") {
            req.body.colors = req.body.colors.split(",").map((entry) => entry.trim()).filter(Boolean)
        }
        if (typeof req.body.tags === "string") {
            req.body.tags = req.body.tags.split(",").map((entry) => entry.trim()).filter(Boolean)
        }

        delete req.body.thumbnail
        delete req.body.image
        delete req.body.images

        if (req.body.discountDate) {
            const inputDate = new Date(req.body.discountDate);
            if (Number.isNaN(inputDate.getTime())) {
                return res.status(400).json({
                    success: false,
                    message: "Discount date must be valid",
                });
            }
        }

        if (!isAdmin) {
            delete req.body.owner;
            delete req.body.status;
        }

        Object.assign(existingProduct, req.body);
        existingProduct.images = images;

        if (req.body.isMain !== undefined) {
            existingProduct.images.map((item) => {
                item.isMain = false;
            });
            if (existingProduct.images[req.body.isMain]) {
                existingProduct.images[req.body.isMain].isMain = true;
            }
        }

        if (req.body.deleteImage !== undefined) {
            existingProduct.images = removeSelectedImages(existingProduct.images, req.body.deleteImage);
            if (existingProduct.images.length > 0 && !existingProduct.images.some(img => img.isMain)) {
                existingProduct.images[0].isMain = true;
            }
        }

        await existingProduct.save();

        res.status(200).json({
            success: true,
            message: "Product details have been updated successfully."
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// single product
const getSingleProduct = async (req,res) => {
    try {
        let {slug} = req.params

        if (!slug) {
            return res.status(400).json({
                success: false,
                message: "Invalid Data"
            });
        }

        let singleProduct = await populateProductRelations(Product.findOne({ slug }))

        if (!singleProduct) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const viewer = getViewer(req)
        const productOwnerId = singleProduct.owner?._id || singleProduct.owner
        const canViewUnapproved = viewer && (
            viewer.role === "admin" ||
            (productOwnerId && String(productOwnerId) === String(viewer._id))
        )

        if (singleProduct.status !== "approved" && !canViewUnapproved) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        res.status(200).json({
            success : true,
            message : "Single Product",
            data : sanitizeProductForResponse(singleProduct)
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: `Internal server error : ${error.message}`
        })
    }
}


// rating
const ratingController = async (req, res) => {
    try {
        const { productId, rating, comment, headline } = req.body
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            })
        }
        const user = req.user._id

        if (!productId || rating === undefined || rating === "" || !user) {
            return res.status(400).json({
                success: false,
                message: "Please fill all the fields"
            })
        }

        const ratingValue = Number(rating)

        if (Number.isNaN(ratingValue) || ratingValue < 1 || ratingValue > 5) {
            return res.status(400).json({
                success: false,
                message: "Rating must be between 1 and 5"
            })
        }

        if (!mongoose.isValidObjectId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product id"
            })
        }

        const existingProduct = await Product.findOne({ _id: productId })

        if (!existingProduct) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            })
        }

        const existingOrder = await Order.findOne({
            owner: user,
            status: /^paid$/i,
            $or: [
                { "products.productId": existingProduct._id },
                { "products.productId._id": existingProduct._id }
            ]
        })

        if (!existingOrder) {
            return res.status(400).json({
                success: false,
                message: "You are not eligible to review this product"
            })
        }

        const existingReview = await Review.findOne({
            user,
            product: productId
        })

        if (existingReview) {
            return res.status(409).json({
                success: false,
                message: "You have already reviewed this product"
            })
        }

        let images = []

        if (req.files) {
            req.files.map((item) => {
                images.push({
                    url: item.path
                })
            })
        }

        const review = await new Review({
            user,
            product: productId,
            rating: ratingValue,
            comment,
            headline: headline ? String(headline).trim() : "",
            images
        }).save()

        await recalculateProductRating(productId)

        return res.status(201).json({
            success: true,
            message: "Review submitted successfully",
            data: review
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: `Internal server error : ${error.message}`
        })
    }
}


// update review
const updateReviewController = async (req, res) => {
    try {
        const { id } = req.params
        const user = req.user._id
        const { rating, comment, headline } = req.body

        const existingReview = await Review.findOne({ _id: id })

        if (!existingReview) {
            return res.status(404).json({
                success: false,
                message: "Review not found"
            })
        }

        if (existingReview.user.toString() !== user.toString()) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to update this review"
            })
        }

        if (rating !== undefined && rating !== "") {
            const ratingValue = Number(rating)

            if (Number.isNaN(ratingValue) || ratingValue < 1 || ratingValue > 5) {
                return res.status(400).json({
                    success: false,
                    message: "Rating must be between 1 and 5"
                })
            }

            existingReview.rating = ratingValue
        }

        if (comment !== undefined) {
            existingReview.comment = comment
        }

        if (headline !== undefined) {
            existingReview.headline = String(headline).trim()
        }

        let images = [...existingReview.images]

        if (req.files) {
            req.files.map((item) => {
                images.push({
                    url: item.path
                })
            })
        }

        existingReview.images = images

        if (req.body.deleteImage !== undefined) {
            existingReview.images = removeSelectedImages(existingReview.images, req.body.deleteImage)
        }

        await existingReview.save()
        await recalculateProductRating(existingReview.product)

        return res.status(200).json({
            success: true,
            message: "Review updated successfully",
            data: existingReview
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: `Internal server error : ${error.message}`
        })
    }
}

// public: get reviews for a product
const getProductReviews = async (req, res) => {
    try {
        const { id } = req.params

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product id"
            })
        }

        const existingProduct = await Product.findById(id)

        if (!existingProduct) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            })
        }

        const { page, limit, skip } = parsePagination(req.query, {
            defaultLimit: 100,
            maxLimit: 100
        })

        const [reviews, stats, totalReviews] = await Promise.all([
            Review.find({ product: id })
                .populate("user", "fullName")
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Review.aggregate([
                { $match: { product: new mongoose.Types.ObjectId(id) } },
                {
                    $group: {
                        _id: null,
                        averageRating: { $avg: "$rating" },
                        count: { $sum: 1 }
                    }
                }
            ]),
            Review.countDocuments({ product: id })
        ])

        const averageRating = stats.length ? Number(stats[0].averageRating.toFixed(2)) : 0

        return res.status(200).json({
            success: true,
            message: "Reviews fetched successfully",
            averageRating,
            count: totalReviews,
            ...buildPaginationMeta(totalReviews, page, limit),
            data: reviews
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: `Internal server error : ${error.message}`
        })
    }
}

// admin: list all reviews
const getAllReviewsController = async (req, res) => {
    try {
        const { productId } = req.query
        const filter = {}

        if (productId) {
            if (!mongoose.isValidObjectId(productId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product id"
                })
            }
            filter.product = productId
        }

        const { page, limit, skip } = parsePagination(req.query)
        const [total, reviews] = await Promise.all([
            Review.countDocuments(filter),
            Review.find(filter)
                .populate("user", "fullName email")
                .populate("product", "title slug")
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
        ])

        return res.status(200).json({
            success: true,
            message: "All reviews fetched successfully",
            count: reviews.length,
            ...buildPaginationMeta(total, page, limit),
            data: reviews
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: `Internal server error : ${error.message}`
        })
    }
}

// admin: delete review for moderation
const deleteReviewController = async (req, res) => {
    try {
        const { id } = req.params

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid review id"
            })
        }

        const review = await Review.findByIdAndDelete(id)

        if (!review) {
            return res.status(404).json({
                success: false,
                message: "Review not found"
            })
        }

        await recalculateProductRating(review.product)

        return res.status(200).json({
            success: true,
            message: "Review deleted successfully"
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: `Internal server error : ${error.message}`
        })
    }
}

const EXPORT_ROW_LIMIT = 5000

// export products as excel
const exportProductsController = async (req, res) => {
    try {
        const products = await Product.find({})
            .select('title description shortDescription price discountPrice discountType stock status sku slug images category subCategory owner')
            .populate('category', 'name')
            .populate('subCategory', 'name')
            .populate('owner', 'fullName')
            .sort({ createdAt: -1, _id: -1 })
            .limit(EXPORT_ROW_LIMIT)
            .lean()

        const workbook = new ExcelJS.Workbook()
        const worksheet = workbook.addWorksheet('Products')

        worksheet.columns = [
            { header: 'Title', key: 'title', width: 25 },
            { header: 'Description', key: 'description', width: 35 },
            { header: 'Short Description', key: 'shortDescription', width: 35 },
            { header: 'Price', key: 'price', width: 12 },
            { header: 'Discount Price', key: 'discountPrice', width: 15 },
            { header: 'Discount Type', key: 'discountType', width: 15 },
            { header: 'Stock', key: 'stock', width: 10 },
            { header: 'Status', key: 'status', width: 12 },
            { header: 'SKU', key: 'sku', width: 20 },
            { header: 'Slug', key: 'slug', width: 25 },
            { header: 'Category', key: 'category', width: 20 },
            { header: 'Sub Category', key: 'subCategory', width: 20 },
            { header: 'Owner', key: 'owner', width: 25 },
            { header: 'Images', key: 'images', width: 40 }
        ]

        products.forEach((product) => {
            worksheet.addRow({
                title: product.title || '',
                description: product.description || '',
                shortDescription: product.shortDescription || '',
                price: product.price || 0,
                discountPrice: product.discountPrice || 0,
                discountType: product.discountType || '',
                stock: product.stock || 0,
                status: product.status || '',
                sku: product.sku || '',
                slug: product.slug || '',
                category: product.category ? product.category.name : '',
                subCategory: product.subCategory ? product.subCategory.name : '',
                owner: product.owner ? (product.owner.fullName || '') : '',
                images: product.images && product.images.length
                    ? product.images.map((image) => image.url).join(', ')
                    : ''
            })
        })

        const buffer = await workbook.xlsx.writeBuffer()

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        res.setHeader('Content-Disposition', 'attachment; filename="products.xlsx"')

        return res.send(buffer)
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: `Internal server error : ${error.message}`
        })
    }
}


module.exports = {createproduct , allproducts , deleteProduct ,categoryWiseProducts , subCategoryWiseProducts ,  ownerWiseProducts , bulkProductUpload , updateProduct , getSingleProduct , ratingController , updateReviewController , exportProductsController, getProductReviews , getAllReviewsController , deleteReviewController}
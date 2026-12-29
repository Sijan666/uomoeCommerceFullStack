const User = require('../models/userSchema')
const Categories = require('../models/categorySchema')
const SubCategory = require('../models/subCategorySchema')
const Product = require('../models/productSchema')
const Cart = require('../models/cartSchema')
const { invalidateUserCache } = require('../middlewares/roleMiddleware')
const { parsePagination, buildPaginationMeta } = require('../utils/pagination')
const Category = Categories

// all users
const alluserController = async (req,res) => {
    try {
        const { page, limit, skip } = parsePagination(req.query)
        const [users, total] = await Promise.all([
            User.find({})
                .select('-password')
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            User.countDocuments()
        ])
        return res.status(200).json({
            success : true,
            message : `${users.length} users found`,
            count: users.length,
            ...buildPaginationMeta(total, page, limit),
            data : users
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}


// all registered accounts (safe projection)
const registeredUsersController = async (req, res) => {
    try {
        const { page, limit, skip } = parsePagination(req.query)
        const [users, total] = await Promise.all([
            User.find({})
                .select("_id fullName email role isVerified authProvider createdAt")
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            User.countDocuments()
        ])

        return res.status(200).json({
            success: true,
            message: `${users.length} users found`,
            count: users.length,
            ...buildPaginationMeta(total, page, limit),
            data: users
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// delete user
const deleteUserController = async (req, res) => {
    try {
        const { id } = req.params;

        const existingUser = await User.findById(id);

        if (!existingUser) {
            return res.status(404).json({
                success: false,
                message: "user not found"
            });
        }

        const products = await Product.find({ owner: id }).select('_id');

        if (products.length > 0) {
            const productIds = products.map((product) => product._id);

            const existingInCart = await Cart.findOne({ productId: { $in: productIds } });

            if (existingInCart) {
                return res.status(400).json({
                    success: false,
                    message: "Cannot delete vendor because their product is currently in a user's cart"
                });
            }
        }

        const deletedUser = await User.findByIdAndDelete(id);
        invalidateUserCache(id);

        return res.status(200).json({
            success: true,
            message: "user deleted successfully"
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        });
    }
};


// single user
const singleUserController = async (req,res) => {
    try {
        let {id} = req.params

        let data = await User.findById({_id:id}).select('-password')
        if (!data) {
            return res.status(404).json({
                success: false,
                message: "user not found"
            })
        }
        return res.status(200).json({
            success : true,
            message : `User information`,
            data : data
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}


// active user
const activeUserController = async (req,res) => {
    try {
        const { page, limit, skip } = parsePagination(req.query)
        const filter = { status: 'active' }
        const [data, total] = await Promise.all([
            User.find(filter)
                .select('-password')
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            User.countDocuments(filter)
        ])
        return res.status(200).json({
            success : true,
            message : `Active user information`,
            count: data.length,
            ...buildPaginationMeta(total, page, limit),
            data : data
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}


// deactive user
const deactiveUserController = async (req,res) => {
    try {
        const { page, limit, skip } = parsePagination(req.query)
        const filter = { status: 'deactive' }
        const [data, total] = await Promise.all([
            User.find(filter)
                .select('-password')
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            User.countDocuments(filter)
        ])
        return res.status(200).json({
            success : true,
            message : `Deactive user information`,
            count: data.length,
            ...buildPaginationMeta(total, page, limit),
            data : data
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}


// update user by admin
const updateUserController = async (req,res) => {
    try {
        let {id} = req.params

        let updatedUser = await User.findByIdAndUpdate({_id:id},req.body,{new:true})
        if (!updatedUser) {
            return res.status(404).json({
                success: false,
                message: "user not found"
            })
        }
        invalidateUserCache(id);
        return res.status(200).json({
            success : true,
            message : "User updated successfully",
            data : updatedUser
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}


// update category
const updateCategory = async (req, res) => {
    try {
        let { id } = req.params;

        if (req.body.name) {
            req.body.name = req.body.name.toLowerCase();
        }

        const updatedCategory = await Categories.findByIdAndUpdate(id, req.body, { new: true });

        if (!updatedCategory) {
            return res.status(404).json({
                success: false,
                message: "category not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "category updated successfully",
            data: updatedCategory
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error"
        });
    }
};


// delete category
const deleteCategory = async (req, res) => {
    try {
        let { id } = req.params;

        const deletedCategory = await Categories.findByIdAndDelete(id);

        if (!deletedCategory) {
            return res.status(404).json({
                success: false,
                message: "category not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "category deleted successfully"
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error"
        });
    }
};


// category status
const categoryStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        const updatedCategory = await Category.findByIdAndUpdate(id, { status },{ new: true });

        if (!updatedCategory) {
            return res.status(404).json({ 
                success: false, 
                message: "Category not found" 
            });
        }

        return res.status(200).json({
            success: true,
            message: "Category status changed successfully",
            data: updatedCategory
        });
    } catch (error) {
        return res.status(500).json({ 
            success: false, 
            message: error.message 
        });
    }
};


// admin create category
const createCategoryController = async (req, res) => {
    try {
        const { name, status } = req.body;

        if (!name || !String(name).trim()) {
            return res.status(400).json({
                success: false,
                message: "name is missing"
            });
        }

        const normalizedName = String(name).trim().toLowerCase();
        const existingCategory = await Categories.findOne({ name: normalizedName });

        if (existingCategory) {
            return res.status(400).json({
                success: false,
                message: "Category already exist"
            });
        }

        const allowedStatuses = ["active", "deactive", "rejected"];
        const categoryStatusValue = status || "active";

        if (!allowedStatuses.includes(categoryStatusValue)) {
            return res.status(400).json({
                success: false,
                message: "Invalid category status"
            });
        }

        const category = await new Categories({
            name: normalizedName,
            status: categoryStatusValue,
            owner: req.user ? req.user._id : null
        }).save();

        return res.status(201).json({
            success: true,
            message: "Category created successfully",
            data: category
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        });
    }
};

// admin: list all categories
const allCategoriesController = async (req, res) => {
    try {
        const { page, limit, skip } = parsePagination(req.query)
        const [total, categories] = await Promise.all([
            Categories.countDocuments(),
            Categories.find({})
                .populate('owner', 'fullName email')
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
        ])

        return res.status(200).json({
            success: true,
            message: "All categories fetched successfully",
            count: categories.length,
            ...buildPaginationMeta(total, page, limit),
            data: categories
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: list all subcategories
const allSubCategoriesController = async (req, res) => {
    try {
        const { page, limit, skip } = parsePagination(req.query)
        const [total, subCategories] = await Promise.all([
            SubCategory.countDocuments(),
            SubCategory.find({})
                .populate('parentCategory', 'name status')
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
        ])

        return res.status(200).json({
            success: true,
            message: "All subcategories fetched successfully",
            count: subCategories.length,
            ...buildPaginationMeta(total, page, limit),
            data: subCategories
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: create subcategory
const createSubCategoryController = async (req, res) => {
    try {
        const name = String(req.body.name || "").trim().toLowerCase()
        const parentCategory = req.body.parentCategory || req.body.category
        const status = req.body.status || "active"
        const allowedStatuses = ["active", "deactivate", "rejected"]

        if (!name || !parentCategory) {
            return res.status(400).json({
                success: false,
                message: "Name and parent category are required"
            })
        }

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid subcategory status"
            })
        }

        const parent = await Categories.findById(parentCategory)

        if (!parent) {
            return res.status(404).json({
                success: false,
                message: "Parent category not found"
            })
        }

        const existing = await SubCategory.findOne({ name })

        if (existing) {
            return res.status(400).json({
                success: false,
                message: "Subcategory already exists"
            })
        }

        const subCategory = await new SubCategory({
            name,
            parentCategory,
            status
        }).save()

        return res.status(201).json({
            success: true,
            message: "Subcategory created successfully",
            data: subCategory
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: update subcategory
const updateSubCategoryController = async (req, res) => {
    try {
        const { id } = req.params
        const allowedStatuses = ["active", "deactivate", "rejected"]
        const updates = {}

        if (req.body.name !== undefined) {
            const name = String(req.body.name || "").trim().toLowerCase()

            if (!name) {
                return res.status(400).json({
                    success: false,
                    message: "Subcategory name cannot be empty"
                })
            }

            updates.name = name
        }

        const parentCategory = req.body.parentCategory || req.body.category

        if (parentCategory !== undefined) {
            const parent = await Categories.findById(parentCategory)

            if (!parent) {
                return res.status(404).json({
                    success: false,
                    message: "Parent category not found"
                })
            }

            updates.parentCategory = parentCategory
        }

        if (req.body.status !== undefined) {
            if (!allowedStatuses.includes(req.body.status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid subcategory status"
                })
            }

            updates.status = req.body.status
        }

        const subCategory = await SubCategory.findByIdAndUpdate(id, updates, { new: true })

        if (!subCategory) {
            return res.status(404).json({
                success: false,
                message: "Subcategory not found"
            })
        }

        return res.status(200).json({
            success: true,
            message: "Subcategory updated successfully",
            data: subCategory
        })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: "Subcategory already exists"
            })
        }

        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: update subcategory status
const subCategoryStatusController = async (req, res) => {
    try {
        const { id } = req.params
        const { status } = req.body

        if (!["active", "deactivate", "rejected"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid subcategory status"
            })
        }

        const subCategory = await SubCategory.findByIdAndUpdate(id, { status }, { new: true })

        if (!subCategory) {
            return res.status(404).json({
                success: false,
                message: "Subcategory not found"
            })
        }

        return res.status(200).json({
            success: true,
            message: "Subcategory status updated successfully",
            data: subCategory
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: delete subcategory
const deleteSubCategoryController = async (req, res) => {
    try {
        const { id } = req.params
        const linkedProduct = await Product.findOne({ subCategory: id }).select('_id')

        if (linkedProduct) {
            return res.status(400).json({
                success: false,
                message: "Cannot delete subcategory while products are assigned to it"
            })
        }

        const subCategory = await SubCategory.findByIdAndDelete(id)

        if (!subCategory) {
            return res.status(404).json({
                success: false,
                message: "Subcategory not found"
            })
        }

        return res.status(200).json({
            success: true,
            message: "Subcategory deleted successfully"
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

module.exports = {
    alluserController,
    registeredUsersController,
    deleteUserController,
    singleUserController,
    activeUserController,
    deactiveUserController,
    updateUserController,
    updateCategory,
    deleteCategory,
    categoryStatus,
    createCategoryController,
    allCategoriesController,
    allSubCategoriesController,
    createSubCategoryController,
    updateSubCategoryController,
    subCategoryStatusController,
    deleteSubCategoryController
}

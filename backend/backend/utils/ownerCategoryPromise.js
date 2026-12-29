const Categories = require('../models/categorySchema')
const SubCategory = require('../models/subCategorySchema')

const ownerCategoryPromise = async (id) => {
    try {
        const categories = await Categories.find({ owner: id, status: 'active' })
            .populate('owner', 'fullName')
            .lean()

        if (!categories || categories.length === 0) {
            return []
        }

        const categoryIds = categories.map((item) => item._id)
        const subcategories = await SubCategory.find({
            parentCategory: { $in: categoryIds },
            status: 'active'
        }).lean()

        const groupedSubcategories = new Map()
        subcategories.forEach((subcategory) => {
            const key = String(subcategory.parentCategory)
            if (!groupedSubcategories.has(key)) {
                groupedSubcategories.set(key, [])
            }
            groupedSubcategories.get(key).push(subcategory)
        })

        return categories.map((item) => ({
            ...item,
            subCategory: groupedSubcategories.get(String(item._id)) || []
        }))
    } catch (error) {
        console.error('[ERROR] ownerCategoryPromise failed:', error && error.message ? error.message : error)
        return []
    }
}

module.exports = ownerCategoryPromise

const mongoose = require("mongoose");
const { Schema } = mongoose;

const subCategorySchema = new Schema({
    name: {
        type: String,
        required: true,
        unique: true,
    },
    status: {
        type: String,
        enum: ['active' , 'deactivate' , 'rejected'] ,
        default: 'deactivate'
    },
    parentCategory : {
        type : Schema.Types.ObjectId,
        ref : "Categories"
    }
})

module.exports = mongoose.model("SubCategory", subCategorySchema);
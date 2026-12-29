const mongoose = require("mongoose");
const Boutique = require("../models/boutiqueSchema");
const ContactInquiry = require("../models/contactInquirySchema");
const Appointment = require("../models/appointmentSchema");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inquiryTopics = [
  "Order & Shipping",
  "Private Styling",
  "Press & Wholesale",
  "General Inquiry",
];

const defaultBoutiques = [
  {
    name: "Mayfair Atelier",
    city: "London",
    region: "LONDON",
    address: "18 Mount Street, Mayfair, London W1K 2RF",
    hours: "Mon–Sat, 10:00–19:00",
    email: "london@uomo-archive.com",
    flagship: true,
    coordinates: "51.5108, -0.1472",
    sortOrder: 1,
  },
  {
    name: "Brera Flagship",
    city: "Milan",
    region: "MILAN",
    address: "Via della Moscova 18, 20121 Milano",
    hours: "Mon–Sat, 10:00–19:30",
    email: "milan@uomo-archive.com",
    flagship: true,
    coordinates: "45.4778, 9.1885",
    sortOrder: 2,
  },
  {
    name: "SoHo Salon",
    city: "New York",
    region: "NEW YORK",
    address: "112 Greene Street, New York, NY 10012",
    hours: "Mon–Sat, 10:00–18:00",
    email: "newyork@uomo-archive.com",
    flagship: false,
    coordinates: "40.7241, -73.9992",
    sortOrder: 3,
  },
  {
    name: "Aoyama House",
    city: "Tokyo",
    region: "TOKYO",
    address: "5-4-30 Minami-Aoyama, Minato City, Tokyo",
    hours: "Daily, 11:00–20:00",
    email: "tokyo@uomo-archive.com",
    flagship: false,
    coordinates: "35.6626, 139.7123",
    sortOrder: 4,
  },
  {
    name: "Saint-Honoré Atelier",
    city: "Paris",
    region: "PARIS",
    address: "238 Rue Saint-Honoré, 75001 Paris",
    hours: "Mon–Sat, 10:00–19:00",
    email: "paris@uomo-archive.com",
    flagship: true,
    coordinates: "48.8661, 2.3260",
    sortOrder: 5,
  },
];

const makeReference = (prefix, id) =>
  `UOMO-${prefix}-${String(id).slice(-8).toUpperCase()}`;

const seedBoutiques = async () => {
  const existingCount = await Boutique.countDocuments();

  if (existingCount === 0) {
    await Boutique.insertMany(defaultBoutiques);
  }
};

const getBoutiques = async (req, res) => {
  try {
    await seedBoutiques();
    const boutiques = await Boutique.find({ status: "active" }).sort({
      sortOrder: 1,
      createdAt: 1,
    });

    return res.status(200).json({
      success: true,
      message: "Boutiques fetched successfully",
      data: boutiques,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "server error",
      error: error.message,
    });
  }
};

const createContactInquiry = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const phone = String(req.body.phone || "").trim();
    const topic = String(req.body.topic || "General Inquiry").trim();
    const message = String(req.body.message || "").trim();

    if (!name || !email || !message) {
      return res.status(400).json({
        success: false,
        message: "Please complete your name, email, and message",
      });
    }

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    if (!inquiryTopics.includes(topic)) {
      return res.status(400).json({
        success: false,
        message: "Please choose a valid inquiry topic",
      });
    }

    const inquiry = await new ContactInquiry({
      name,
      email,
      phone,
      topic,
      message,
    }).save();

    return res.status(201).json({
      success: true,
      message: "Inquiry submitted successfully",
      data: {
        ...inquiry.toObject(),
        reference: makeReference("INQ", inquiry._id),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "server error",
      error: error.message,
    });
  }
};

const createAppointment = async (req, res) => {
  try {
    const boutiqueId = String(req.body.boutiqueId || "").trim();
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const dateValue = String(req.body.date || "").trim();

    if (!boutiqueId || !name || !email || !dateValue) {
      return res.status(400).json({
        success: false,
        message: "Please complete the boutique, name, email, and date",
      });
    }

    if (!mongoose.isValidObjectId(boutiqueId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid boutique id",
      });
    }

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    const preferredDate = new Date(`${dateValue}T00:00:00.000Z`);

    if (Number.isNaN(preferredDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid preferred date",
      });
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    if (preferredDate < today) {
      return res.status(400).json({
        success: false,
        message: "Appointment date cannot be in the past",
      });
    }

    const boutique = await Boutique.findOne({
      _id: boutiqueId,
      status: "active",
    });

    if (!boutique) {
      return res.status(404).json({
        success: false,
        message: "Boutique not found",
      });
    }

    const appointment = await Appointment.create({
      boutique: boutique._id,
      name,
      email,
      preferredDate,
    });

    return res.status(201).json({
      success: true,
      message: "Appointment request submitted successfully",
      data: {
        ...appointment.toObject(),
        boutique,
        reference: makeReference("VISIT", appointment._id),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "server error",
      error: error.message,
    });
  }
};

const getContactInquiries = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const [total, inquiries] = await Promise.all([
      ContactInquiry.countDocuments(),
      ContactInquiry.find({})
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Contact inquiries fetched successfully",
      count: inquiries.length,
      ...buildPaginationMeta(total, page, limit),
      data: inquiries,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "server error",
      error: error.message,
    });
  }
};

const getAppointments = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const [total, appointments] = await Promise.all([
      Appointment.countDocuments(),
      Appointment.find({})
        .populate("boutique")
        .sort({ preferredDate: 1, createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Appointments fetched successfully",
      count: appointments.length,
      ...buildPaginationMeta(total, page, limit),
      data: appointments,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "server error",
      error: error.message,
    });
  }
};

module.exports = {
  getBoutiques,
  createContactInquiry,
  createAppointment,
  getContactInquiries,
  getAppointments,
};

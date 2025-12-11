import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

// ============================
// BACKEND-ALIGNED TYPES
// ============================

interface ShopDTO {
  shopId: number;
  shopName: string;
  shopDescr: string;
  shopAddress: string;
  location: string;
  contactNumber: string;
  shopImageURL?: string;
  status: string;
  isOpen: boolean;
  ownerId: number;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
}

interface CreateShopSuccess {
  shop: ShopDTO;
  message: string;
}

// validation error from @ExceptionHandler: Record<fieldName, message>
type CreateShopValidationError = Record<string, string>;

// generic server error: { message: string }
interface CreateShopServerError {
  message: string;
}

// ====================================
// AXIOS INSTANCE
// ====================================

const API = axios.create({
  baseURL: "http://localhost:8080/api",
});

// ====================================
// MAIN COMPONENT
// ====================================

const SellerRegisterFlow: React.FC = () => {
  const [step, setStep] = useState(1);
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user, token } = useAuth();

  const [understood, setUnderstood] = useState(false);

  const [form, setForm] = useState({
    shopName: "",
    shopDescr: "",
    shopAddress: "",
    location: "",
    contactNumber: "",
  });

  const [errors, setErrors] = useState<{
    shopName: string;
    location: string;
    shopAddress: string;
    contactNumber: string;
    shopDescr: string;
  }>({
    shopName: "",
    location: "",
    shopAddress: "",
    contactNumber: "",
    shopDescr: "",
  });

  const [requirements, setRequirements] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) setRequirements(e.target.files[0]);
  };

  // ==========================
  // FRONTEND VALIDATION
  // ==========================

  const validateStep3 = () => {
    const newErrors = {
      shopName: form.shopName.trim() ? "" : "Shop name is required.",
      location: form.location ? "" : "Please select a location.",
      shopAddress: form.shopAddress.trim() ? "" : "Shop address is required.",
      contactNumber: /^[0-9]{10,15}$/.test(form.contactNumber.trim())
        ? ""
        : "Contact number must be 10–15 digits.",
      shopDescr: form.shopDescr.trim()
        ? ""
        : "Shop description is required.",
    };

    setErrors(newErrors);
    return Object.values(newErrors).every((e) => e === "");
  };

  // ==========================
  // SUBMIT FORM
  // ==========================

  const handleSubmit = async () => {
    // Frontend validation first
    if (!validateStep3()) {
      toast({
        title: "Missing or invalid fields",
        variant: "destructive",
        description: "Please review the highlighted fields before submitting.",
      });
      return;
    }

    if (!user || !token) {
      toast({
        title: "Not logged in",
        variant: "destructive",
        description: "Please log in to continue.",
      });
      navigate("/login");
      return;
    }

    const payload = {
      shopName: form.shopName.trim(),
      shopDescr: form.shopDescr.trim(),
      shopAddress: form.shopAddress.trim(),
      location: form.location,
      contactNumber: form.contactNumber.trim(),
    };

    setSubmitting(true);

    try {
      // 1️⃣ Create the shop
      const response = await API.post<CreateShopSuccess>("/shops", payload, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      const data = response.data;
      const shopId = data.shop.shopId;

      // 2️⃣ Upload documents (if any)
      if (requirements) {
        try {
          const formData = new FormData();
          // backend expects @RequestParam("files") MultipartFile[]
          formData.append("files", requirements);

          await API.post(`/shops/${shopId}/documents`, formData, {
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "multipart/form-data",
            },
          });
        } catch (uploadErr) {
          const ue = uploadErr as any;
          const uploadMsg =
            ue?.response?.data?.message ||
            ue?.message ||
            "Shop created, but document upload failed.";

          toast({
            title: "Partial success",
            variant: "destructive",
            description: uploadMsg,
          });

          // Still move to success screen since shop exists
          setStep(4);
          setSubmitting(false);
          return;
        }
      }

      toast({
        title: "Application submitted",
        description: data.message,
      });

      setStep(4);
    } catch (err) {
      const error = err as any;
      const status = error?.response?.status;
      const data = error?.response?.data;

      // 400 VALIDATION ERROR from backend (Map<String, String>)
      if (status === 400 && data && typeof data === "object" && !Array.isArray(data)) {
        const fieldErrors: Partial<typeof errors> = {};

        (["shopName", "shopDescr", "shopAddress", "location", "contactNumber"] as const).forEach(
          (field) => {
            if (data[field]) {
              fieldErrors[field] = String(data[field]);
            }
          }
        );

        if (Object.keys(fieldErrors).length > 0) {
          setErrors((prev) => ({
            ...prev,
            ...fieldErrors,
          }));

          toast({
            title: "Please fix the highlighted fields",
            variant: "destructive",
            description: "Some fields still have issues based on server validation.",
          });

          setSubmitting(false);
          return;
        }
      }

      // OTHER ERRORS (500, network, etc.)
      const msg: string =
        data?.message ||
        error?.message ||
        "Submission failed. Please try again.";

      toast({
        title: "Submission failed",
        variant: "destructive",
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // STEP 2 GUARD FOR REQUIREMENTS
  const handleRequirementsStep = () => {
    if (!requirements) {
      toast({
        title: "Missing document",
        variant: "destructive",
        description:
          "Please upload your ID + business proof before continuing.",
      });
      return;
    }
    setStep(3);
  };

  const progress = { 1: "25%", 2: "50%", 3: "75%", 4: "100%" }[step];

  // ====================================
  // UI
  // ====================================

  return (
    <div className="min-h-screen bg-gray-50">
      {/* PROGRESS BAR */}
      <div className="w-full bg-white shadow-sm py-4 px-6 relative">
        <div className="max-w-5xl mx-auto">
          <button
            onClick={() => navigate("/")}
            className="text-sm text-fp-pink hover:text-fp-pink/80 absolute left-8 top-1/2 -translate-y-1/2"
          >
            ← Back
          </button>

          <div className="text-sm font-medium mb-2 text-gray-600">
            Step {step} of 4
          </div>

          <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-fp-pink transition-all duration-500"
              style={{ width: progress }}
            />
          </div>
        </div>
      </div>

      {/* CONTENT LAYOUT */}
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-10 py-12 px-6">
        {/* LEFT SIDE INTRO */}
        <div className="space-y-8 px-4">
          <h1 className="text-4xl font-bold text-fp-pink">
            Join Our Wildcats Community, Be a WildEats Partner Today!
          </h1>
          <p className="text-gray-600 leading-relaxed">
            Get access to thousands of hungry Wildcats and grow your business.
          </p>
        </div>

        {/* RIGHT SIDE FORM */}
        <div className="bg-white shadow-md p-8 rounded-xl">
          {/* STEP 1 */}
          {step === 1 && (
            <>
              <h2 className="text-2xl font-bold mb-3">Before You Begin</h2>

              <p className="text-gray-600 mb-4 leading-relaxed">
                You're about to apply as a WildEats Partner Seller. Before
                continuing, make sure you are ready with the required documents
                and information.
              </p>

              <div className="bg-gray-50 border rounded-lg p-4 mb-6">
                <p className="font-semibold text-gray-800 mb-2">
                  What you’ll need:
                </p>
                <ul className="text-gray-600 text-sm space-y-1">
                  <li>• Valid Government ID (Owner)</li>
                  <li>• Proof of Business (Permit / Barangay Clearance)</li>
                  <li>• Shop’s exact address & contact number</li>
                  <li>• Brief shop description</li>
                </ul>
              </div>

              <label className="flex items-center gap-2 mb-6 cursor-pointer">
                <input
                  type="checkbox"
                  checked={understood}
                  onChange={(e) => setUnderstood(e.target.checked)}
                  className="scale-110"
                />
                <span className="text-gray-700 text-sm">
                  I have reviewed the requirements and I’m ready to proceed.
                </span>
              </label>

              <button
                disabled={!understood}
                onClick={() => setStep(2)}
                className={`w-full py-3 rounded-lg text-white font-semibold transition ${
                  understood
                    ? "bg-fp-pink hover:bg-fp-pink/90"
                    : "bg-gray-400 cursor-not-allowed"
                }`}
              >
                Start Application
              </button>
            </>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <>
              <h2 className="text-2xl font-bold mb-4">
                Upload Business Requirement
              </h2>

              <p className="text-gray-600 text-sm mb-4">
                Upload one file containing your ID and business permit.
                Accepted formats: PDF, PNG, JPG.
              </p>

              <input
                type="file"
                onChange={handleFile}
                className="w-full border p-3 rounded bg-white"
              />

              {requirements && (
                <p className="text-green-600 text-sm mt-2">
                  Selected file: {requirements.name}
                </p>
              )}

              <div className="flex justify-between mt-8">
                <button
                  onClick={() => setStep(1)}
                  className="px-6 py-3 border rounded-lg"
                >
                  Back
                </button>

                <button
                  onClick={handleRequirementsStep}
                  className="px-6 py-3 bg-fp-pink text-white rounded-lg hover:bg-fp-pink/90"
                >
                  Continue
                </button>
              </div>
            </>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <>
              <h2 className="text-2xl font-bold mb-6">Shop Information</h2>

              <p className="text-gray-600 text-sm mb-6">
                Fill out accurate details so customers can discover your shop.
              </p>

              <div className="space-y-4">
                {/* SHOP NAME */}
                <div>
                  <label className="text-sm font-medium text-gray-700">
                    Shop Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Tiger Milk Tea"
                    className={`w-full border p-3 rounded mt-1 ${
                      errors.shopName ? "border-red-500 bg-red-50" : ""
                    }`}
                    value={form.shopName}
                    onChange={(e) => {
                      setForm({ ...form, shopName: e.target.value });
                      if (errors.shopName)
                        setErrors({ ...errors, shopName: "" });
                    }}
                  />
                  {errors.shopName && (
                    <p className="text-red-500 text-xs mt-1">
                      {errors.shopName}
                    </p>
                  )}
                </div>

                {/* LOCATION */}
                <div>
                  <label className="text-sm font-medium text-gray-700">
                    Canteen Location
                  </label>
                  <select
                    className={`w-full border p-3 rounded mt-1 ${
                      errors.location ? "border-red-500 bg-red-50" : ""
                    }`}
                    value={form.location}
                    onChange={(e) => {
                      setForm({ ...form, location: e.target.value });
                      if (errors.location)
                        setErrors({ ...errors, location: "" });
                    }}
                  >
                    <option value="">Select Location</option>
                    <option value="JHS Canteen">JHS Canteen</option>
                    <option value="Main Canteen">Main Canteen</option>
                    <option value="Preschool Canteen">
                      Preschool Canteen
                    </option>
                    <option value="Frontgate">Frontgate</option>
                    <option value="Backgate">Backgate</option>
                  </select>
                  {errors.location && (
                    <p className="text-red-500 text-xs mt-1">
                      {errors.location}
                    </p>
                  )}
                </div>

                {/* ADDRESS */}
                <div>
                  <label className="text-sm font-medium text-gray-700">
                    Full Shop Address
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Main Canteen, Stall #4"
                    className={`w-full border p-3 rounded mt-1 ${
                      errors.shopAddress ? "border-red-500 bg-red-50" : ""
                    }`}
                    value={form.shopAddress}
                    onChange={(e) => {
                      setForm({ ...form, shopAddress: e.target.value });
                      if (errors.shopAddress)
                        setErrors({ ...errors, shopAddress: "" });
                    }}
                  />
                  {errors.shopAddress && (
                    <p className="text-red-500 text-xs mt-1">
                      {errors.shopAddress}
                    </p>
                  )}
                </div>

                {/* CONTACT */}
                <div>
                  <label className="text-sm font-medium text-gray-700">
                    Contact Number
                  </label>
                  <input
                    type="text"
                    placeholder="10–15 digit number"
                    className={`w-full border p-3 rounded mt-1 ${
                      errors.contactNumber ? "border-red-500 bg-red-50" : ""
                    }`}
                    value={form.contactNumber}
                    onChange={(e) => {
                      setForm({ ...form, contactNumber: e.target.value });
                      if (errors.contactNumber)
                        setErrors({ ...errors, contactNumber: "" });
                    }}
                  />
                  {errors.contactNumber && (
                    <p className="text-red-500 text-xs mt-1">
                      {errors.contactNumber}
                    </p>
                  )}
                </div>

                {/* DESCRIPTION */}
                <div>
                  <label className="text-sm font-medium text-gray-700">
                    Shop Description
                  </label>
                  <textarea
                    placeholder="Describe what you serve and what makes your shop special."
                    className={`w-full border p-3 rounded h-28 mt-1 ${
                      errors.shopDescr ? "border-red-500 bg-red-50" : ""
                    }`}
                    value={form.shopDescr}
                    onChange={(e) => {
                      setForm({ ...form, shopDescr: e.target.value });
                      if (errors.shopDescr)
                        setErrors({ ...errors, shopDescr: "" });
                    }}
                  />
                  {errors.shopDescr && (
                    <p className="text-red-500 text-xs mt-1">
                      {errors.shopDescr}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-between mt-8">
                <button
                  onClick={() => setStep(2)}
                  className="px-6 py-3 border rounded-lg"
                  disabled={submitting}
                >
                  Back
                </button>

                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className={`px-6 py-3 rounded-lg text-white ${
                    submitting
                      ? "bg-gray-400 cursor-not-allowed"
                      : "bg-fp-pink hover:bg-fp-pink/90"
                  }`}
                >
                  {submitting ? "Submitting..." : "Submit Application"}
                </button>
              </div>
            </>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="text-center py-16">
              <h2 className="text-3xl font-bold mb-4 text-fp-pink">
                Application Submitted 🎉
              </h2>
              <p className="text-gray-600 mb-6 max-w-md mx-auto">
                Thank you for applying! Our verification team will review your
                submission. We’ll notify you once your shop has been approved.
              </p>

              <button
                onClick={() => navigate("/")}
                className="px-6 py-3 bg-fp-pink text-white rounded-lg hover:bg-fp-pink/90"
              >
                Return to Home
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SellerRegisterFlow;

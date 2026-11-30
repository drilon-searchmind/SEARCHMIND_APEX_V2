import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import connectToDatabase from "@root/lib/mongodb";
import Customer from "@/models/Customer";
import CustomDashboardInput from "@/models/CustomDashboardInput";
import { isAuraCustomerName } from "@/lib/auraCustomerProfile";

/** @deprecated use isAuraCustomerName */
export const AURA_CUSTOMER_NAME = "Aura - EMOB";

/**
 * Session and customer check shared by the Aura input routes.
 * Returns { error: { message, status } } or { session, customer }.
 * Guests (external users) may read and write when the customer is in their sharedCustomers list —
 * Data inputs (conversions, budgets, goals, campaign filter) are meant for Aura guest editors too.
 */
export async function requireAuraAccess(customerId) {
    const session = await getServerSession(authOptions);
    if (!session?.user) return { error: { message: "Unauthorized", status: 401 } };
    if (!customerId) return { error: { message: "Missing customerId", status: 400 } };
    if (session.user.isExternal) {
        const shared = (session.user.sharedCustomers || []).map((id) => String(id));
        if (!shared.includes(String(customerId))) {
            return { error: { message: "Forbidden", status: 403 } };
        }
    }
    await connectToDatabase();
    const customer = await Customer.findById(customerId).select("customerName CustomerSettings.customDashboardsEnabled").lean();
    if (!customer || !isAuraCustomerName(customer.customerName) || customer.CustomerSettings?.customDashboardsEnabled !== true) {
        return { error: { message: "Not available for this customer", status: 404 } };
    }
    return { session, customer };
}

export async function getInputs(customerId, dashboard) {
    const docs = await CustomDashboardInput.find({ customer: customerId, dashboard }).lean();
    return Object.fromEntries(docs.map((d) => [d.key, d.data]));
}

export async function setInput(customerId, dashboard, key, data, updatedBy) {
    await CustomDashboardInput.findOneAndUpdate(
        { customer: customerId, dashboard, key },
        { $set: { data, updatedBy: updatedBy || "" } },
        { upsert: true, new: true }
    );
}

import { Box } from "@mui/material";
import { Navigate, Route, Routes } from "react-router-dom";
import DashboardLayout from "./components/DashboardLayout";
import FiltersProvider from "./components/FiltersProvider";
import { ProductIndexProvider } from "./components/ProductIndexProvider";
import CustomersPage from "./pages/CustomersPage";
import CustomerBansPage from "./pages/CustomerBansPage";
import CustomerProfilePage from "./pages/CustomerProfilePage";
import DrillDownPage from "./pages/DrillDownPage";
import RevenuePage from "./pages/RevenuePage";
import OverviewPage from "./pages/OverviewPage";
import OrdersPage from "./pages/OrdersPage";
import StockPage from "./pages/StockPage";
import BackordersPage from "./pages/BackordersPage";
import PreordersPage from "./pages/PreordersPage";
import PackingPage from "./pages/PackingPage";
import AdminPage from "./pages/AdminPage";
import DocumentTemplatesPage from "./pages/DocumentTemplatesPage";
import PrintJobsPage from "./pages/PrintJobsPage";
import PurchaseOrdersPage from "./pages/PurchaseOrdersPage";
import ReturnsPage from "./pages/ReturnsPage";
import ReshipmentsPage from "./pages/ReshipmentsPage";
import ChatInboxPage from "./pages/ChatInboxPage";
import SiteHealthPage from "./pages/SiteHealthPage";
import SeoPage from "./pages/SeoPage";
import ProductHarvesterPage from "./pages/ProductHarvesterPage";
import CartsPage from "./pages/CartsPage";
import VisitorJourneysPage from "./pages/VisitorJourneysPage";
import AppUpdateBanner from "./components/AppUpdateBanner";

import SuppliersPage from "./pages/SuppliersPage";
import SupplierSkuMappingPage from "./pages/SupplierSkuMappingPage";
import SecurityRegisteredAccountsPage from "./pages/SecurityRegisteredAccountsPage";

function App() {
  return (
    <FiltersProvider>
      <ProductIndexProvider>
        <Box sx={{ minHeight: "100vh" }}>
          <AppUpdateBanner />
          <DashboardLayout>
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/orders" element={<OrdersPage />} />
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/customers/bans" element={<CustomerBansPage />} />
                <Route path="/security" element={<Navigate to="/security/registered-accounts" replace />} />
                <Route path="/security/registered-accounts" element={<SecurityRegisteredAccountsPage />} />
                <Route path="/customers/:customerId" element={<CustomerProfilePage />} />
                <Route path="/drill-down" element={<DrillDownPage />} />
                <Route path="/stock" element={<StockPage />} />
                <Route path="/revenue" element={<RevenuePage />} />
                <Route path="/backorders" element={<BackordersPage />} />
                <Route path="/preorders" element={<PreordersPage />} />
                <Route path="/packing" element={<PackingPage />} />
                <Route path="/purchase-orders" element={<PurchaseOrdersPage />} />
                <Route path="/returns" element={<ReturnsPage />} />
                <Route path="/reshipments" element={<ReshipmentsPage />} />
                <Route path="/carts" element={<CartsPage />} />
                <Route path="/journeys" element={<VisitorJourneysPage />} />
                <Route path="/chat" element={<ChatInboxPage />} />
                <Route path="/document-templates" element={<DocumentTemplatesPage />} />
                <Route path="/print-jobs" element={<PrintJobsPage />} />
                <Route path="/suppliers" element={<SuppliersPage />} />
                <Route path="/supplier-sku-mapping" element={<SupplierSkuMappingPage />} />
                <Route path="/product-harvester" element={<ProductHarvesterPage />} />
                <Route path="/site-health" element={<SiteHealthPage />} />
                <Route path="/seo" element={<SeoPage />} />
                <Route path="/admin" element={<AdminPage />} />
              </Routes>
          </DashboardLayout>
        </Box>
      </ProductIndexProvider>
    </FiltersProvider>
  );
}

export default App;

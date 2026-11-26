import * as React from "react";
import { Link } from "wouter";
import { Loader2 } from "lucide-react";

// Ensure App wires these up
import Home from "@/pages/decision-home";
import CardsPage from "@/pages/cards/index";
import CardDetail from "@/pages/cards/slug";
import CompareCardsPage from "@/pages/cards/compare";
import InvestmentsPage from "@/pages/investments/index";
import PlatformDetail from "@/pages/investments/slug";
import ComparePlatformsPage from "@/pages/investments/compare";
import InsurancePage from "@/pages/insurance/index";
import ComingSoon from "@/pages/coming-soon";
import BusinessPage from "@/pages/business/index";
import InsuranceDetail from "@/pages/insurance/slug";
import CompareInsurancePage from "@/pages/insurance/compare";
import LoansPage from "@/pages/loans/index";
import LoanDetail from "@/pages/loans/slug";
import CompareLoansPage from "@/pages/loans/compare";
import CompareHub from "@/pages/compare-hub";
import OffersPage from "@/pages/offers/index";
import OfferDetail from "@/pages/offers/id";
import CashbackPage from "@/pages/offers/cashback";
import CashbackShopPage from "@/pages/offers/cashback-shop";
import CashbackAdminPage from "@/pages/offers/cashback-admin";
import CompaniesPage from "@/pages/companies/index";
import CompanyDetail from "@/pages/companies/slug";
import SearchPage from "@/pages/search";
import CalculatorsHub from "@/pages/calculators/index";
import BestCardCalculator from "@/pages/best-card";
import WalletPlanner from "@/pages/wallet";
import RayyanAdvisor from "@/pages/rayyan";
import MyWalletPage from "@/pages/my-wallet";
import DailyPage from "@/pages/daily";
import CommitmentsPage from "@/pages/commitments";
import DealsPage from "@/pages/deals";
import BankOffersPage from "@/pages/bank-offers";
import { ShopsPage, ShopPage } from "@/pages/shops";
import { RewardsPage, MyPointsPage } from "@/pages/rewards";
import { RewardsShopPage } from "@/pages/rewards-shop";
import WhereToPay from "@/pages/where-to-pay";
import CurrentCardCheckPage from "@/pages/current-card";
import TravelPage from "@/pages/travel";
import FavoritesPage from "@/pages/account/favorites";
import AccountOverview from "@/pages/account/index";
import AccountCards from "@/pages/account/cards";
import AccountOffers from "@/pages/account/offers";
import AccountAlerts from "@/pages/account/alerts";
import AccountSettings from "@/pages/account/settings";
import AdminOverview from "@/pages/admin/index";
import AdminBanks from "@/pages/admin/banks";
import AdminCards from "@/pages/admin/cards";
import AdminCompanies from "@/pages/admin/companies";
import AdminOffers from "@/pages/admin/offers";
import AdminPlatforms from "@/pages/admin/platforms";
import AdminInvestmentProducts from "@/pages/admin/products";
import AdminInsurance from "@/pages/admin/insurance";
import AdminLoans from "@/pages/admin/loans";
import AdminDashboard from "@/pages/admin/dashboard";
import AdminContentAssistant from "@/pages/admin/content-assistant";
import AdminAiTeam from "@/pages/admin/ai-team";
import AdminAiAgent from "@/pages/admin/ai-agent";
import AdminAiTasks from "@/pages/admin/ai-tasks";
import AdminAiTask from "@/pages/admin/ai-task";
import AdminSmartImport from "@/pages/admin/smart-import";
import AdminChangeRequests from "@/pages/admin/change-requests";
import AdminChangeRequest from "@/pages/admin/change-request";
import AdminRecord from "@/pages/admin/record";
import AdminSources from "@/pages/admin/sources";
import AdminPublishBlockers from "@/pages/admin/publish-blockers";
import AdminSeoDrafts from "@/pages/admin/seo-drafts";
import AdminSeoDraft from "@/pages/admin/seo-draft";
import AdminComparisonRules from "@/pages/admin/comparison-rules";
import AdminLogs from "@/pages/admin/logs";
import AdminAdmins from "@/pages/admin/admins";
import Methodology from "@/pages/methodology";
import Learn from "@/pages/learn";
import BanksPage from "@/pages/banks";
import MarketIndexPage from "@/pages/market-index";
import AdminMarketIndex from "@/pages/admin/market-index";
import AdminEmailDigest from "@/pages/admin/email-digest";
import AdminEvents from "@/pages/admin/events";
import AdminDealsTest from "@/pages/admin/deals-test";
import AdminCardChecks from "@/pages/admin/card-checks";
import AdminPointsClaims from "@/pages/admin/points-claims";
import AdminPointsSettings from "@/pages/admin/points-settings";
import AdminPointsRewards from "@/pages/admin/points-rewards";
import AccountPoints from "@/pages/account/points";
import PointsVault from "@/pages/points";
import PointsMarket from "@/pages/points-market";
import EmailUnsubscribePage from "@/pages/email-unsubscribe";
import AboutPage from "@/pages/company/about";
import ContactPage from "@/pages/company/contact";
import ContactInboxPage from "@/pages/company/contact-inbox";
import PrivacyPage from "@/pages/company/privacy";
import TermsPage from "@/pages/company/terms";

export {
  Home,
  CardsPage,
  CardDetail,
  CompareCardsPage,
  InvestmentsPage,
  PlatformDetail,
  ComparePlatformsPage,
  InsurancePage,
  ComingSoon,
  BusinessPage,
  InsuranceDetail,
  CompareInsurancePage,
  LoansPage,
  LoanDetail,
  CompareLoansPage,
  CompareHub,
  OffersPage,
  OfferDetail,
  CashbackPage,
  CashbackShopPage,
  CashbackAdminPage,
  CompaniesPage,
  CompanyDetail,
  SearchPage,
  CalculatorsHub,
  BestCardCalculator,
  WalletPlanner,
  RayyanAdvisor,
  MyWalletPage,
  DailyPage,
  CommitmentsPage,
  DealsPage,
  BankOffersPage,
  ShopsPage,
  ShopPage,
  RewardsPage,
  RewardsShopPage,
  MyPointsPage,
  WhereToPay,
  CurrentCardCheckPage,
  TravelPage,
  FavoritesPage,
  AccountOverview,
  AccountCards,
  AccountOffers,
  AccountAlerts,
  AccountSettings,
  AdminOverview,
  AdminBanks,
  AdminCards,
  AdminCompanies,
  AdminOffers,
  AdminPlatforms,
  AdminInvestmentProducts,
  AdminInsurance,
  AdminLoans,
  AdminDashboard,
  AdminContentAssistant,
  AdminSmartImport,
  AdminAiTeam,
  AdminAiAgent,
  AdminAiTasks,
  AdminAiTask,
  AdminChangeRequests,
  AdminChangeRequest,
  AdminRecord,
  AdminSources,
  AdminPublishBlockers,
  AdminSeoDrafts,
  MarketIndexPage,
  AdminMarketIndex,
  AdminEmailDigest,
  AdminEvents,
  AdminDealsTest,
  AdminCardChecks,
  AdminPointsClaims,
  AdminPointsSettings,
  AdminPointsRewards,
  AccountPoints,
  PointsVault,
  PointsMarket,
  EmailUnsubscribePage,
  AdminSeoDraft,
  AdminComparisonRules,
  AdminLogs,
  AdminAdmins,
  Methodology,
  Learn,
  BanksPage,
  AboutPage,
  ContactPage,
  ContactInboxPage,
  PrivacyPage,
  TermsPage,
};

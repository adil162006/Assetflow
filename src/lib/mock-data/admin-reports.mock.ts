export const adminReportsMockData = {
  employeeByDepartment: [
    { department: "Operations", employees: 24 },
    { department: "Engineering", employees: 18 },
    { department: "Finance", employees: 12 },
    { department: "People", employees: 9 },
  ],
  employeeRoles: [
    { role: "Employee", employees: 82 },
    { role: "Department Head", employees: 14 },
    { role: "Asset Manager", employees: 8 },
    { role: "Admin", employees: 16 },
  ],
  membershipStatus: [{ status: "Active", employees: 112 }, { status: "Inactive", employees: 8 }],
  assetCategories: [
    { category: "Electronics", assets: 160 },
    { category: "Furniture", assets: 120 },
    { category: "Vehicles", assets: 48 },
  ],
  assetLifecycle: [
    { status: "Available", assets: 180 },
    { status: "Allocated", assets: 220 },
    { status: "Maintenance", assets: 20 },
  ],
  auditOverview: [
    { audit: "Q1 Physical Count", status: "Completed", discrepancies: 4 },
    { audit: "Facilities Check", status: "In progress", discrepancies: 2 },
  ],
  resourceBookings: [
    { resource: "Conference Room A", bookings: 42 },
    { resource: "Service Van", bookings: 18 },
    { resource: "Projector Kit", bookings: 31 },
  ],
  departmentAllocation: [
    { department: "Operations", allocatedAssets: 31, utilizationPercent: 82 },
    { department: "Engineering", allocatedAssets: 47, utilizationPercent: 90 },
    { department: "Finance", allocatedAssets: 15, utilizationPercent: 79 },
  ],
  assetUtilization: [
    { assetClass: "Laptops", utilizedPercent: 88, idlePercent: 12 },
    { assetClass: "Meeting rooms", utilizedPercent: 71, idlePercent: 29 },
    { assetClass: "Vehicles", utilizedPercent: 64, idlePercent: 36 },
  ],
  maintenanceFrequency: [
    { category: "Electronics", requests: 14, resolved: 12 },
    { category: "Vehicles", requests: 8, resolved: 7 },
    { category: "Furniture", requests: 5, resolved: 5 },
  ],
  upcomingMaintenanceAndRetirement: [
    { item: "Server Room UPS", type: "Maintenance", dueDate: "2027-01-18", status: "Upcoming" },
    { item: "Fleet Van 12", type: "Retirement", dueDate: "2027-03-01", status: "Planned" },
  ],
};

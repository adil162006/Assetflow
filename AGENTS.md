<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# AssetFlow

## Application Overview

AssetFlow is a multi-tenant Enterprise Asset & Resource Management System (ERP) designed to help organizations digitally manage, track, allocate, and maintain their physical assets and shared resources through a centralized platform.

The application is industry-independent and can be used by offices, schools, hospitals, factories, agencies, and other organizations that need to manage physical assets such as laptops, furniture, vehicles, equipment, meeting rooms, and other shared resources.

The primary goal is to replace manual asset tracking methods such as spreadsheets and paper records with a centralized system that provides visibility into asset ownership, location, condition, availability, and lifecycle.

AssetFlow is a multi-tenant application where multiple organizations use the same platform while maintaining independent organizational data, employees, departments, assets, bookings, maintenance records, and audit information.

Each organization manages its own operations independently.

The application focuses on asset and resource management and does not include purchasing, invoicing, or accounting functionality.

## Core Objectives

- Manage organizational departments and employee directories.
- Maintain asset categories and organizational master data.
- Register, track, and manage physical assets throughout their lifecycle.
- Allocate assets to employees or departments.
- Prevent duplicate allocation of assets.
- Support asset transfer and return workflows.
- Allow employees to book shared resources without scheduling conflicts.
- Manage maintenance requests through an approval workflow.
- Conduct structured asset audits and identify discrepancies.
- Provide operational dashboards, reports, notifications, and activity logs.

## Application Modules

### 1. Authentication and Organization Management

- Users authenticate using Google authentication.
- New users who do not belong to an organization can create an organization.
- The user creating an organization automatically becomes its initial Admin.
- Existing users are routed to their organization after authentication.
- Users can join existing organizations through invitations sent by organization Admins.
- Organization membership determines which organization's data a user can access.
- Each organization operates independently within the platform.

### 2. Dashboard

Provides an operational overview of organizational assets and resources.

Dashboard KPIs include:

- Assets Available
- Assets Allocated
- Maintenance Today
- Active Bookings
- Pending Transfers
- Upcoming Returns
- Overdue Returns

Provides quick actions for registering assets, booking resources, and raising maintenance requests.

### 3. Organization Setup

Accessible to Admins.

Includes:

**Department Management**
- Create, edit, and deactivate departments.
- Assign Department Heads.
- Support parent departments and organizational hierarchy.
- Manage department status.

**Asset Category Management**
- Create and manage asset categories.
- Support categories such as Electronics, Furniture, and Vehicles.
- Support optional category-specific attributes.

**Employee Directory**
- View employee name, email, department, role, and status.
- Add employees through email invitations.
- Promote and demote employees between permitted organizational roles.
- Activate and deactivate employee accounts or memberships.

### 4. Asset Registration and Directory

- Register physical assets.
- Generate unique asset tags.
- Store asset name, category, serial number, acquisition date, acquisition cost, condition, and location.
- Upload asset photographs and documents.
- Identify whether an asset is shared/bookable.
- Search and filter assets using asset tag, serial number, category, status, department, and location.
- Maintain allocation and maintenance history.

Asset lifecycle statuses:

- Available
- Allocated
- Reserved
- Under Maintenance
- Lost
- Retired
- Disposed

### 5. Asset Allocation and Transfer

- Allocate assets to employees or departments.
- Specify expected return dates.
- Prevent allocation of assets that are already allocated.
- Display current asset holder when allocation conflicts occur.
- Allow transfer requests instead of duplicate allocations.
- Support transfer approval workflows.
- Record asset returns and condition check-in notes.
- Automatically flag overdue allocations.
- Maintain allocation and transfer history.

Transfer workflow:

Requested → Approved → Re-allocated

### 6. Resource Booking

- Allow employees to book shared resources such as rooms, vehicles, and equipment.
- Provide calendar-based booking visibility.
- Prevent overlapping bookings for the same resource.
- Support booking cancellation and rescheduling.
- Track booking status.

Booking statuses:

- Upcoming
- Ongoing
- Completed
- Cancelled

### 7. Maintenance Management

- Allow employees to raise maintenance requests.
- Select the affected asset.
- Describe the issue and set priority.
- Attach relevant photographs.
- Route requests through an approval workflow.
- Allow Asset Managers to approve or reject requests.
- Support technician assignment and repair progress tracking.
- Maintain maintenance history for each asset.

Maintenance workflow:

Pending → Approved / Rejected → Technician Assigned → In Progress → Resolved

On approval, the asset moves to Under Maintenance. Once resolved, its status returns to Available, subject to the applicable asset condition and lifecycle rules.

### 8. Asset Audit

- Create structured audit cycles.
- Define audit scope by department or location.
- Specify audit date ranges.
- Assign one or more auditors.
- Allow auditors to verify individual assets.
- Record asset conditions as Verified, Missing, or Damaged.
- Automatically generate discrepancy reports.
- Close audit cycles and retain audit history.
- Update affected asset statuses when discrepancies are confirmed.

### 9. Reports and Analytics

Provide actionable organizational insights, including:

- Asset utilization trends.
- Most-used and idle assets.
- Maintenance frequency by asset and category.
- Assets due for maintenance.
- Assets nearing retirement.
- Department-wise asset allocation.
- Resource booking usage and heatmaps.
- Exportable reports.

### 10. Activity Logs and Notifications

Maintain a record of organizational activities and notify relevant users about:

- Asset assignments.
- Maintenance approvals and rejections.
- Booking confirmations and cancellations.
- Booking reminders.
- Transfer approvals.
- Overdue asset returns.
- Audit discrepancies.

Maintain activity logs containing the actor, action, and timestamp.

## User Roles and Responsibilities

### Admin

- Manages organizational departments.
- Manages asset categories.
- Manages the employee directory.
- Invites employees.
- Promotes and demotes employees.
- Assigns Department Heads and Asset Managers.
- Manages audit cycles.
- Views organization-wide analytics.

### Asset Manager

- Registers and manages assets.
- Allocates assets to employees and departments.
- Approves transfer requests.
- Approves or rejects maintenance requests.
- Manages audit discrepancy resolution.
- Approves asset returns and condition check-in notes.

### Department Head

- Views assets allocated to their department.
- Approves allocation and transfer requests within their department.
- Books shared resources on behalf of their department.

### Employee

- Views assets allocated to them.
- Books shared resources.
- Raises maintenance requests.
- Initiates asset return and transfer requests.

## Multi-Tenant Application Concept

AssetFlow serves multiple independent organizations through one centralized application.

Each organization has its own:

- Employees and memberships.
- Departments.
- Asset categories.
- Assets and allocation records.
- Resource bookings.
- Maintenance requests.
- Audit cycles.
- Notifications and activity logs.

Organizational data must remain isolated between tenants. Users must only be able to access information belonging to organizations in which they have valid membership.

Organization membership and assigned roles determine access permissions.

## Basic Operational Workflow

1. A user authenticates using Google.
2. A user without an organization can create one and becomes its initial Admin.
3. The Admin configures departments and asset categories.
4. The Admin invites employees through email.
5. Employees join their organization and receive the default Employee role.
6. The Admin promotes selected employees to Department Head or Asset Manager.
7. Asset Managers register assets.
8. Assets are allocated to employees or departments, or designated as shared bookable resources.
9. Employees book shared resources while the system prevents overlapping reservations.
10. Employees raise maintenance requests when assets require repairs.
11. Asset Managers approve maintenance before repair work begins.
12. Assets can be transferred or returned through structured workflows.
13. Scheduled audits verify assets and generate discrepancy reports.
14. Notifications, activity logs, dashboards, and reports provide operational visibility.

## Important Business Rules

- Users cannot assign roles to themselves.
- The organization creator becomes the initial Admin.
- Only authorized Admins can manage employee roles.
- Users cannot access another organization's data.
- An asset cannot have conflicting active allocations.
- Shared resource bookings cannot overlap.
- Maintenance work must go through approval before starting.
- Asset lifecycle transitions must follow valid business workflows.
- Historical allocation, maintenance, transfer, and audit records must be retained.
- Overdue returns must be identifiable and surfaced through dashboards and notifications.

## Product Scope

AssetFlow is an Enterprise Asset and Resource Management System.

Its scope includes physical asset tracking, asset allocation, resource booking, maintenance management, auditing, reporting, organizational administration, and operational visibility.

Purchasing, invoicing, accounting, and financial transaction management are outside the scope of this application.

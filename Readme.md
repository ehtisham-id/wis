# Wildlife Information System — Documentation

This branch contains the official documentation and supporting documents for the **Wildlife Information System (WIS)** project.

The documentation is maintained separately from the source-code branches so that project reports, requirements, diagrams, and other reference materials remain organized and easy to access.

## 📚 Project

**Wildlife Information System (WIS)**

The Wildlife Information System is a centralized system designed to store, organize, and provide access to wildlife information through a structured database and RESTful API. The system is intended to support wildlife research, monitoring, conservation, and decision-making.

## 🖼️ Interface Screenshots

<table>
  <tr>
    <td><img src="./resources/images/wis-login.png" alt="WIS Admin Login" width="420"></td>
    <td><img src="./resources/images/wis-dashboard.png" alt="WIS Live GPS Dashboard" width="420"></td>
  </tr>
  <tr>
    <td align="center"><em>Admin login</em></td>
    <td align="center"><em>Live GPS Dashboard</em></td>
  </tr>
  <tr>
    <td><img src="./resources/images/wis-gps-devices.png" alt="WIS GPS Devices" width="420"></td>
    <td><img src="./resources/images/wis-route-history.png" alt="WIS GPS Route History" width="420"></td>
  </tr>
  <tr>
    <td align="center"><em>GPS Devices</em></td>
    <td align="center"><em>Route History &amp; Speed</em></td>
  </tr>
  <tr>
    <td><img src="./resources/images/wis-statistics.png" alt="WIS GPS Statistical Analytics" width="420"></td>
    <td><img src="./resources/images/wis-heatmap.png" alt="WIS GPS Location Heatmap" width="420"></td>
  </tr>
  <tr>
    <td align="center"><em>GPS Statistical Analytics</em></td>
    <td align="center"><em>GPS Location Heatmap</em></td>
  </tr>
</table>

## 📡 GPS Collar Hardware

<p align="center">
  <img src="./resources/images/vertex-plus-collars.png" alt="VERTEX Plus GPS collars for wildlife tracking" width="760">
  <br>
  <em>Figure: VERTEX Plus collars — round collar for carnivores, oval collar for ungulates.</em>
</p>

## 📁 Contents of This Branch

This branch may contain:

* Software Requirements Specification (SRS)
* Project Report
* System Requirements Documentation
* Functional and Non-Functional Requirements
* Use Case Documentation
* Data Flow Diagrams (DFD)
* System Sequence Diagrams
* Activity Diagrams
* Entity Relationship (ER) Diagram
* Class Diagram
* Sequence Diagrams
* System Architecture Documentation
* Interface Design Documentation
* Testing Documentation
* Test Cases and Test Plans
* Other supporting Word/PDF documents

The current SRS includes sections covering Introduction, Software Requirements Specification, Analysis, Design, Implementation, and Testing.

## 📄 Main Document

### Software Requirements Specification (SRS)

The main project document is:

**Wildlife Information System — SRS Version 2.0**

* Document Number: `WIS-SRS-001`
* Version: `2.0`
* Prepared by:

  * Muhammad Ehtisham
  * Muhammad Abbas
  * Fahad Khan

The SRS describes the project's requirements, scope, system analysis, design, implementation, and testing.

## 🗂️Documentation Structure
documentation/
│
├── plan/
│   └── Project planning documents
│
└── srs/
    │
    ├── 1-introduction/
    │
    ├── 2-requirements/
    │
    ├── 3-analysis/
    │
    ├── 4-design/
    │
    ├── 5-implementation/
    │
    └── 6-testing/
```

> The folder names and files can be changed according to the actual documents added to this branch.

## 🔍 Project Scope

The WIS documentation covers a centralized database containing wildlife information such as animal profiles, population data, movement tracking, DNA records, health, behavior, and environmental data. It also defines a RESTful API for exchanging structured wildlife data.

The documented user roles include:

* Data Entry Operators
* Researchers
* Government Officials
* System Administrators

Each role has a different level of access to the system.

## ⚙️ Technology

According to the project documentation, the planned technology stack includes:

* **Backend:** Node.js + Express.js
* **Database:** PostgreSQL or MongoDB
* **API:** RESTful API
* **Authentication:** JWT
* **Frontend:** HTML, CSS, JavaScript, React
* **Version Control:** Git / GitHub
* **Data Formats:** JSON and CSV
* **Future Hosting:** AWS or DigitalOcean

## 🔄 Development Process

The project follows an **Agile development model**. Development is divided into short sprints, with each sprint involving planning, development, testing, and review. Feedback from each sprint can be used to improve subsequent development.

The documented sprint structure includes:

| Sprint   | Main Activity                                               |
| -------- | ----------------------------------------------------------- |
| Sprint 1 | Database design, implementation, and basic data entry       |
| Sprint 2 | API development and user authentication                     |
| Sprint 3 | Search, filtering, and export functionality                 |
| Sprint 4 | Testing, bug fixing, UI improvements, and final integration |

## 👥 Team

**Wildlife Information System Team**

* Muhammad Ehtisham
* Muhammad Abbas
* Fahad Khan

## 📌 Branch Purpose

This branch is intended **only for project documentation**.

Source code, backend implementation, frontend implementation, and other development files should be maintained in their respective branches.





## 📌 Note

This branch is for the project's documentation and provides a single location for team members, instructors, and reviewers to access the latest project documents.

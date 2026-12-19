
# Hosting Parties

## 1. Tech Stack and Its Purpose

The application will be built using open-source tools and will run on a self-hosted server. No AWS account is required.

- **Frontend – React + JavaScript + Tailwind CSS:** Builds the website and its pages.
- **Kubernetes (K3s) – Container orchestration:** Runs and manages the application's containers on the server.
- **Knative – Serverless backend:** Runs backend services and functions on Kubernetes. It can automatically scale services based on incoming requests and scale them down to zero when idle.
- **PostgreSQL – Application database:** Stores users, parties, invitations, RSVPs, menu details and chat messages.
- **Keycloak – Authentication:** Handles user registration, login and access.
- **SeaweedFS – Photos and media:** Stores party photos and other uploaded files using an S3-compatible API.
- **OpenSearch – Search option:** Supports searching parties, guests and other information. Can be added later if PostgreSQL search is enough initially.
- **Leaflet + OpenStreetMap – Maps:** Displays the party location and the guest's current location.
- **GraphHopper – Routes:** Finds a route from the guest's location to the party venue.
- **Finch – Local containers:** Runs the required services locally during development.
- **Caddy – Reverse proxy:** Routes requests to the frontend and backend and handles HTTPS.

Ceph was considered as an alternative for photo storage, but SeaweedFS is simpler for this project. OpenSearch is optional and is not required for the first version.

## 2. System Architecture

```text
                 Host / Guests
                      |
                      v
          React + JavaScript + Tailwind
                      |
                      v
                 Caddy Proxy
                      |
                      v
                Kubernetes (K3s)
                      |
                      v
                   Knative
             Serverless Backend
                      |
        +-------------+--------------+
        |             |              |
        v             v              v
   PostgreSQL     Keycloak       SeaweedFS
   App data       Login          Photos
        |
        +-------------+--------------+
                      |
                      v
                  OpenSearch
                 (Optional)

       Leaflet + OpenStreetMap
              Maps display
                      |
                  GraphHopper
                 Route finding

       Finch runs the services
       in local containers.
```

The frontend sends requests to the backend. The backend checks the user's access, processes the request and reads or updates the database. K3s manages the containers, while Knative handles the deployment and scaling of backend services. Photos are stored in SeaweedFS, while their details are stored in PostgreSQL. Keycloak manages login. Leaflet displays maps, and GraphHopper calculates routes.

## 3. Features Required

| Frontend | Backend | Database |
|---|---|---|
| Landing page | Serve application pages and APIs | User details |
| Account creation and login | Authentication through Keycloak | User profiles |
| Host a party | Create, update and delete parties | Party details |
| Send personalized invitations | Generate invitation messages and links | Invitation details and tokens |
| Open an invitation without installing the app | Validate invitation links | Invitation status |
| Accept or reject an invitation (with or without reason) | Handle RSVP responses | RSVPs |
| View RSVP status | Provide host RSVP dashboard | RSVP history and status |
| Share menu page | Create and update party menus | Menu items |
| Add food allergies and items to avoid | Save guest food preferences | Allergies and dislikes |
| Add food items guests would like to eat | Save guest food preferences | Likes and dietary preferences |
| Share party location | Save venue address and coordinates | Party location |
| View map and current location | Provide map and route information | Venue coordinates |
| Find a route to the party | Calculate route using GraphHopper | No route data required initially |
| Bail out / cancel attendance, with or without reason | Update RSVP and notify the host | Cancellation details |
| Chat for each party | Send and retrieve party messages | Chat messages |
| Upload and view party photos | Handle authorized image uploads and downloads | Image details and storage keys |
| View party updates | Send and display announcements | Announcements |
| Search parties and other information | Search using PostgreSQL or OpenSearch | Searchable application data |

### Main frontend pages

- Landing page
- Account creation and login
- Host dashboard
- Create party page
- Invitation page
- RSVP page
- Guest list and RSVP dashboard
- Menu and food preferences page
- Party location and map page
- Party chat page
- Image gallery
- Party announcements

### Main backend responsibilities

- User authentication and access control
- Party creation and management
- Invitation generation and validation
- RSVP handling and cancellation
- Menu and food preference management
- Party location and route handling
- Party chat
- Image upload and download
- Notifications and announcements
- Search

### Main database information

- Users and profiles
- Parties and party details
- Invitations and invitation status
- RSVPs and cancellation reasons
- Menu items and updates
- Guest allergies, dislikes and likes
- Party locations
- Chat messages
- Image details and storage locations
- Party announcements

## Notes

- Guests should be able to open an invitation and RSVP without installing the application.
- Only authorized party members should be able to access that party's chat and gallery.
- Actual image files are stored in SeaweedFS. PostgreSQL stores only image details and storage keys.
- OpenSearch can be added later. PostgreSQL is enough for basic search.
- K3s manages the containers, while Knative runs and scales serverless backend services.
- Finch is used to run containers locally; it is not the production hosting platform.
- The application can run locally or on a college/team server. Open-source software is free to use, but a public server, domain and internet connection may still have costs.


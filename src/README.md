# Mergington High School Activities API

A super simple FastAPI application that allows students to view and sign up for extracurricular activities.

## Features

- View all available extracurricular activities
- Sign up for activities
- View current school announcements
- Signed-in teachers can add, edit, and delete announcements from the header dialog

## Getting Started

1. Install the dependencies:

   ```
   pip install -r requirements.txt
   ```

2. Run the application:

   ```
   uvicorn src.app:app --reload
   ```

3. Open your browser and go to:
   - API documentation: http://localhost:8000/docs
   - Alternative documentation: http://localhost:8000/redoc

## API Endpoints

| Method | Endpoint                                                          | Description                                                         |
| ------ | ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| GET    | `/activities`                                                     | Get all activities with their details and current participant count |
| POST   | `/activities/{activity_name}/signup?email=student@mergington.edu` | Sign up for an activity                                             |
| GET    | `/announcements` | Get currently active announcements (public) |
| GET    | `/announcements/manage` | List all announcements, including scheduled and expired (sign-in required) |
| POST   | `/announcements` | Create an announcement (sign-in required) |
| PUT    | `/announcements/{id}` | Update an announcement (sign-in required) |
| DELETE | `/announcements/{id}` | Delete an announcement (sign-in required) |

## Data Model

The application uses a simple data model with meaningful identifiers:

1. **Activities** - Uses activity name as identifier:

   - Description
   - Schedule
   - Maximum number of participants allowed
   - List of student emails who are signed up

2. **Students** - Uses email as identifier:
   - Name
   - Grade level

3. **Announcements** - Use a generated ID, title, message, optional `start_date`,
   and required `expiration_date`. Dates use `YYYY-MM-DD` and are inclusive in UTC.
   Omit the start date to publish immediately. Expired announcements remain
   available in the management dialog but are not shown publicly.

Data persists in MongoDB at `mongodb://localhost:27017/`, in the
`mergington_high` database. Start MongoDB before running the application.
Commands above run from the repository root. A sample announcement is inserted
when the announcements collection is first created; deleting all messages does
not recreate the sample on restart.

Announcement management requires an eight-hour server-side session issued by
`POST /auth/login`. The browser uses an HttpOnly, SameSite=Strict cookie (Secure
over HTTPS). `GET /auth/check-session` validates that cookie, and
`POST /auth/logout` revokes it. A username alone does not grant access.

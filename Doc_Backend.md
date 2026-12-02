# Area - Back-end Technology Selection

## 1. Context and needs

For our project, we chose to use NestJS with Typescript for the application server, and MongoDB for the database. This document compares the needs of the project, the alternatives we compared, the evidence we produced and the trade offs we accepted.

The server holds all the business logic of the application. The web client (Vue) and the mobile client (Flutter) only display the data and send the actions of the user. The openAPI description set in the server is the contract between the clients and the server. The database choice is detailed in the persistence document.

Here are the requirements we identified from the subject, which drove us to this choice :

- Register, confirm the accounts, log in (login + OAuth)
- Connect each user to third-party services through OAuth
- Run the workflows on the server, even when no client is open
- Store the users, the workflows and their history
- Describe the API with openAPI for both clients
- Provide the about.json file (services, actions and reactions)
- Add new services easily, without breaking the existing ones
- Built and run with a Docker compose

## 2. Application server : NestJS

Our team chose NestJS because it gives a clear organisation to the code, because it uses Typescript like the web client, and because one member of the team already worked with it during her internship. This experience helped us start quickly, but it was not our only argument, so we compared it to other solutions.

Here are the comparisons we made before taking our decision :

| | NestJS | Express | FastAPI (Python) |
|---|---|---|---|
| For | Clear structure imposed, each part of the app has its own place. Ready-made tools for login, OAuth and API documentation. Same language as the web client. Already used by one of us. | Very simple and very popular. Lots of tutorials and examples. Quick to start. | Simple and readable code. API documentation generated automatically. |
| Against | Longer to learn at the beginning. More files to write for a small feature. | No structure imposed. With many services and several developers, the code can quickly get messy. Every tool has to be chosen and connected by hand. | One more language in the project. No code shared with the web client. Few of us are comfortable with Python. |

Speed was not a deciding factor : all three are fast enough for our project, and most of the waiting time comes from the external services anyway. What made the difference is the structure NestJS imposes, which matters a lot when several of us add services at the same time.

**Alternatives ruled out**

- **Spring Boot (Java):** reliable and well organised, but heavier to set up, and it would add a third language next to Typescript and Dart.
- **Django (Python):** made for complete websites with their own pages. We only need an API, so most of it would not be used.

## 3. How NestJS covers our needs

In NestJS, each service (GitHub, Google...) has its own module. Adding a new service means adding a module, without touching the rest of the code. This is the main reason behind our choice, since every member of the team can work on their own service in parallel.

NestJS also provides ready-made tools for the login and for OAuth, so we did not have to build them from scratch. It can run tasks on a schedule inside the server, which is how we check the actions regularly and trigger the reactions without any client open. The openAPI description is generated from the code, so it stays up to date for both clients. Finally, NestJS has an official integration for MongoDB, and the server runs in a standard Node.js Docker image.

## 4. Evidence

We checked our choice against the MVP :

| Question | How we checked | Result |
|---|---|---|
| Workflows with no client open | Enabled a workflow, then closed the web and mobile clients | The reactions kept triggering |
| Adding a service | Added a new service in its own module | No change needed in the rest of the code |
| API documentation | Changed a route of the API | The documentation was updated automatically |
| Launching the server | `docker compose up` on a clean machine | Server running on port 8080 with no manual step |

## 5. Trade offs accepted

- **Learning time :** NestJS has its own way of organising the code, which took some time for those who never used it. The member who knew it helped the others get started.
- **More files :** a small feature needs several files. The NestJS command line tool generates most of them for us.
- **Dependency on the framework :** our code follows the NestJS rules, so changing framework later would take work. We accept it since the scope of the project is fixed.

# Area - Front-end Technology Selection
 
## 1. Context and needs
 
For our project, we chose to use Vue as a framework for the web client, in addition to Typescript with Tailwind CSS, and Flutter for the mobile/Android client. This document compares the needs of the project, the alternatives we compared, the evidence we produced and the trade offs we accepted.
 
Both clients handle solely presentation and interactions. Everything related to the business logic and system engineering lives on the server of the application, which runs on NestJS. The openAPI description set in the server is the contract between the clients and the server.
 
Here are the requirements we identified from the subject, which drove us to these choices :
 
- Register, confirm the accounts, log in (login + OAuth)
- Subscribe to services through the OAuth
- Workflow builder (web only)
- List the workflows, enable and disable them, any other actions
- WCAG AA and accessibility audit report
- At least two languages available (french and english)
- Configurable server address
- Built and run with a Docker compose
## 2. Web client : VueJS
 
Our team chose Vue because of how easy it is to get the hang of it, since its templates stay close to HTML, and because it shares Typescript with the server. We added Tailwind CSS for consistency in style and Vite as the build tool.
 
Here are the comparisons we made before taking our decision :
 
| | Vue | React | Svelte |
| --- | --- | --- | --- |
| **For** | Fast to learn. Templates close to HTML, so semantic tags are easy to control. Good TypeScript support | Most widely used, huge ecosystem. Many libraries for a workflow builder (canvas, drag and drop). | Very light and fast. Little code. |
| **Against** | Smaller ecosystem than React. Fewer specialized libraries. | JSX is further from HTML. Many choices to make (router, state…). | Smaller ecosystem. Nobody on the team knows it. |
 
WCAG AA depends on how we write the code, not on the framework: all three can reach it. Vue's advantage is that what we write is close to the final HTML, so it is easier to check.
 
### Alternatives ruled out
 
- **Nuxt:** a full-stack framework, which the subject discourages. We build Vue as a plain single-page app served by a container.
- **Flutter for the web as well:** one codebase for both clients is tempting. We rule it out because Flutter web draws the interface in a canvas, which makes a WCAG AA audit much harder than with standard HTML.
## 3. Mobile Client : Flutter
 
We choose Flutter because one team member has already shipped an app with it, and it builds the required Android APK easily (with iOS possible as a bonus).
 
| | Flutter | React Native |
| --- | --- | --- |
| **For** | Already used by the majority of the team. Same rendering on every phone. Accessibility through the `Semantics` widget. Built-in translations (`flutter_localizations`). APK built with one command, which works inside Docker. | Same language as the web client and the server (TypeScript). Could share types with the web client. |
| **Against** | One more language in addition (Dart). No code shared with the web client. | Nobody on the team has shipped an app with it. Relies more on native components, so on their versions. |
 
The mobile scope is smaller than the web scope: building workflows is out of scope on mobile. The app lists workflows, enables and disables them, and shows what they did.

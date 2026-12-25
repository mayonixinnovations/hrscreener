# Mayonix internships: screening and interviews

One app with two ways in:

- **Intern:** signs in with Google, chooses a role and answers 25 questions in 20 minutes.
- **Interviewer:** sees everyone who finished the screening, runs the interview, and makes the shortlist.

Both use one Google Sheet, which holds the questions, marks the answers and keeps all results.

## Try it on your computer

    npm install
    npm run dev

Open the address it prints. While `API_URL` in `src/config.js` is empty, both sides show demo data and nothing is saved.

## 1. Google Sheet

1. Create a new Google Sheet. Do not reuse the one from QuizAppJava.
2. Choose Extensions > Apps Script. Replace everything in `Code.gs` with `google-apps-script/Code.gs`.
3. Add a second script file called `Questions` and paste in `google-apps-script/Questions.gs`. Save.
4. Choose `setup` in the toolbar and press Run. Google asks you to allow it. For your own script it may say "Google hasn't verified this app": choose Advanced, then continue.
5. The Sheet now has these tabs: Settings, Questions, Results, Interviews and Interview questions.
6. In Settings, check **Interviewers**. It starts with your own Google email. Add others, separated by commas.
7. Choose Deploy > New deployment > Web app. Execute as: **Me**. Who has access: **Anyone**. Copy the address ending in `/exec`.

"Anyone" lets the web page reach the script. The script itself checks every sign-in with Google, and only the emails in Interviewers can see candidates.

## 2. Connect the app

Paste the `/exec` address into `API_URL` in `src/config.js`.

## 3. Netlify

1. Run `npm run build`, then drag the `dist` folder onto Netlify, or connect a GitHub repository as you did for QuizAppJava (build command `npm run build`, publish directory `dist`).
2. In Google Cloud > Credentials, open the OAuth client from QuizAppJava. Under "Authorized JavaScript origins" add your new Netlify address, plus `http://localhost` and `http://localhost:5173` for testing. This can take a while to start working.
3. If the OAuth consent screen is in "Testing", only listed test users can sign in. Publish it before you share the link.

## 4. Before you share the link

1. In Settings, set Opens to a time in the past.
2. On the Netlify address, take the screening yourself as an Intern.
3. Go back to the first page, choose Interviewer, and check that you appear in the list. Rate yourself and check the Interviews tab in the Sheet.
4. Delete your rows in Results and Interviews, then set Opens and Closes to the real times.

Send candidates the address ending in `#intern`, for example `https://your-site.netlify.app/#intern`.

## On the interview day

- Open the interviewer side and sign in while you still have good internet.
- If the internet drops, keep going, even if you reload. Work is kept on that computer and sent to the Sheet when the internet returns. Wait for "Saved to the Google Sheet" before you sign out or clear the browser.
- Two interviewers can work at once. If both change the same candidate, the app asks which version to keep.
- Signing in lasts 12 hours. Sign out at the end, which also removes candidate details from that computer.

| To do this | Do this |
| --- | --- |
| Change opening times, minutes, cut-off or interview date | Edit the Settings tab |
| Give or remove interviewer access | Edit Interviewers in the Settings tab |
| Change a screening question | Edit the Questions tab, but not while the screening is open |
| Change an interview question | Use the Questions page in the app |
| Let someone take the screening again | Delete their row in Results |
| Add someone who did not take the screening | Use "Add walk-in" or "Add a list" in the app |

- In Results, "Started" with no score means the person never sent their answers. They do not appear in the interview list.
- "Left page" counts how often they switched away. It is a reason to ask, not proof of cheating.
- In Interviews, do not edit the ID, Version, Device or Data columns. The app reads them.
- If you change `Code.gs` later, choose Deploy > Manage deployments > Edit > New version. The address stays the same.

## Keep private

`google-apps-script/Questions.gs` holds the correct answers, so `.gitignore` keeps it out of GitHub.
Share the Google Sheet only with interviewers, and delete the results when you no longer need them.

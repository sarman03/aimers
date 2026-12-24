# Video storage: limits, costs and Cloudflare setup

How recorded lectures are stored on the Aimers website, what it costs, and how to switch it on.
Prices and Cloudflare steps were checked on 21 December 2026.

## In short

- Lecture videos are kept in **Cloudflare R2**, a private online storage service.
- The website side is built. **The storage account still has to be connected** (steps below). Until then, videos and study material can't be uploaded on the live site.
- The first **10 GB is free**, which is about 16 to 33 one-hour lectures.
- After that, 100 one-hour lectures cost **less than $1 a month**. Students watching costs nothing extra.
- The price per GB goes up in 2027. See [Costs](#costs).

## How it works

1. A teacher or admin records the lecture on their computer. Free Google Meet can't record, so use a free screen recorder such as OBS.
2. They upload it from **Recorded lectures** in the admin or teacher panel. The video goes straight from their browser to Cloudflare.
3. Students watch it on the website under **Recorded lectures**.

**Who can watch:** students with active access to the lecture's batch. A lecture marked "Free for every signed-in student" is open to anyone with an account.

**How videos are protected:** the storage is private, each video link stops working after 4 hours, the student's email is shown over the video, and there is no download button. This makes copying harder, but nothing can fully stop someone recording their screen.

The same storage also holds **study material files** and the website's **nightly backups**, so connecting it switches on all three.

## Limits

| What | Limit |
|---|---|
| One lecture video | 2 GB, MP4 (best), MOV or WebM |
| One study material file | 50 MB: PDF, Word, PowerPoint, Excel, JPG, PNG, WebP, TXT or ZIP |
| Uploads per teacher or admin | 60 an hour |
| Total storage | No limit. Above 10 GB is paid |
| Number of students watching | No limit set by the website or by R2's pricing |

**Typical size:** one hour at 720p is about 300 to 600 MB. Record at 720p as MP4 (H.264). 1080p files are larger and cost more to store.

## Costs

### What is free every month

| What | Free amount |
|---|---|
| Storage | 10 GB |
| Uploading and listing files ("Class A" requests) | 1 million |
| Reading files, including watching videos ("Class B" requests) | 10 million |
| Data sent to students | Always free, no limit |

### What is charged above that

| What | Price |
|---|---|
| Storage, until 15 March 2027 (only if R2 is turned on before 1 January 2027) | $0.015 per GB per month |
| Storage, after that date, or from the start if R2 is turned on from 1 January 2027 | **$0.0185 per GB per month** |
| Class A requests | $4.50 per million |
| Class B requests | $0.36 per million |

Turning R2 on before 1 January 2027 keeps the lower price until 15 March 2027. The saving is small, so there is no need to rush.

### Examples

These assume 300 to 600 MB per one-hour lecture. The free 10 GB is already taken off.

| One-hour lectures | Storage used | Cost per month at $0.015 | Cost per month at $0.0185 |
|---|---|---|---|
| 25 | 8 to 15 GB | $0 to $0.08 | $0 to $0.09 |
| 100 | 30 to 60 GB | $0.30 to $0.75 | $0.37 to $0.93 |
| 300 | 90 to 180 GB | $1.20 to $2.55 | $1.48 to $3.15 |
| 500 | 150 to 300 GB | $2.10 to $4.35 | $2.59 to $5.37 |
| 1,000 | 300 to 600 GB | $4.35 to $8.85 | $5.37 to $10.92 |

- Cloudflare charges in US dollars. Tax and your bank's currency fee may be added.
- Storage is charged **every month** for as long as the videos are kept.
- Part of a GB counts as a full GB.

### Estimates in rupees, if recordings are never deleted

The cost does **not** compound. Each month you pay for everything stored at that time, and the first 10 GB is free **every** month. The bill grows only because the number of recordings grows. If you stop adding videos, it stays the same.

These use the 2027 price ($0.0185) and ₹100 per dollar, so **1 GB costs about ₹1.85 a month**. The dollar was about ₹96 in September 2026, so this is rounded up.

**Example, adding 10 GB every month:**

| Month | Total stored | Paid for | Bill that month |
|---|---|---|---|
| 1 | 10 GB | 0 GB | ₹0 |
| 2 | 20 GB | 10 GB | about ₹18.50 |
| 3 | 30 GB | 20 GB | about ₹37 |

**Over a longer time (the bill for that one month):**

| After | Adding 10 GB a month (about 20 hours of video) | Adding 40 GB a month (about 80 hours of video) |
|---|---|---|
| 1 month | ₹0 | ₹56 |
| 6 months | ₹93 | ₹426 |
| 1 year | ₹204 | ₹870 |
| 2 years | ₹426 | ₹1,758 |
| 3 years | ₹648 | ₹2,646 |

**Total paid over each whole year:**

| Year | Adding 10 GB a month | Adding 40 GB a month |
|---|---|---|
| First | about ₹1,220 | about ₹5,550 |
| Second | about ₹3,890 | about ₹16,210 |
| Third | about ₹6,550 | about ₹26,860 |

- The hours assume about 500 MB per hour of video at 720p. 1080p files are larger and cost more.
- Tax and bank fees are not included. If 18% GST is added, ₹204 becomes about ₹240.
- Students watching is still free, however many watch.

**To work out any month:** (total GB stored − 10) × ₹1.85

### Keeping the cost down

- Record at 720p.
- You can keep every recording. If you ever want to remove one, delete it from the website's Recorded lectures page, which also deletes the video file.
- After a video finishes uploading, always save the lecture. If you leave without saving, the file stays in storage and still takes up space.
- Set a budget alert (step 7).

## Setting up Cloudflare R2

You need a Cloudflare login, a payment card, and access to the website's Netlify account.

**Keep the keys private.** Never send them by chat, email or screenshot, and never save them in the project's code.

### Step 1: Create a Cloudflare account

1. Go to <https://dash.cloudflare.com> and sign up. Use an email that Aimers will always have access to.
2. Confirm the email, then turn on two-step login in your Cloudflare profile.

You don't need to move the website or its domain to Cloudflare.

### Step 2: Turn on R2

1. In the menu, open **Storage & databases → R2 → Overview**.
2. Complete the checkout to add R2. You may be asked for a card even though you start on the free amount.

### Step 3: Create a private bucket

A bucket is the folder that holds all the files.

1. On the R2 page, choose **Create bucket**.
2. Name it `aimers-files`. Names can use only small letters, numbers and hyphens.
3. For **Location**, choose **Asia-Pacific**, or leave it on automatic. **Don't** choose a jurisdiction such as the EU: the website can't connect to those buckets.
4. Keep the storage class as **Standard**. The free 10 GB doesn't apply to Infrequent Access.
5. Create the bucket.

**Leave public access off.** Don't turn on the `r2.dev` address or add a custom domain, or people could open videos without logging in.

### Step 4: Allow uploads from the website

1. Open the bucket and go to **Settings**.
2. Under **CORS Policy**, choose **Add CORS policy**.
3. In the **JSON** tab, replace everything with this:

```json
[
  {
    "AllowedOrigins": ["https://aimersbyarmaansood.com"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

4. Save. The address must be exactly as shown, with no `/` at the end.

### Step 5: Create the access key

1. Go back to **R2 → Overview**. Under **Account Details**, choose **Manage** next to **API Tokens**.
2. Choose **Create Account API token**.
3. Set the permission to **Object Read & Write**.
4. Limit it to the `aimers-files` bucket only.
5. If it asks for an expiry, choose no expiry. If the key expires, uploads and videos stop working.
6. Create it, then copy the **Access Key ID** and the **Secret Access Key** into a password manager. **The secret is shown only once.**
7. Copy the **Account ID** from Account Details on the R2 page too.

### Step 6: Add the keys to Netlify

1. In Netlify, open the Aimers site, then **Project configuration → Environment variables**.
2. Add these four variables. Choose **All scopes** for each one.

| Name | Value |
|---|---|
| `R2_ACCOUNT_ID` | Account ID |
| `R2_ACCESS_KEY_ID` | Access Key ID |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key |
| `R2_BUCKET` | `aimers-files` |

3. Mark the secret access key as secret if Netlify offers it.
4. Open **Deploys** and start a new deploy. The keys only work after it finishes.

### Step 7: Set a budget alert

1. In Cloudflare, open **Manage Account → Billing → Billable Usage**.
2. Choose **Budget alerts → Create budget alert**.
3. Set a small amount, such as $5.

This only sends an email. It doesn't stop the charges.

### Step 8: Test it

- [ ] In the admin, upload a short MP4 lecture for a test batch and save it.
- [ ] Log in as a student with access to that batch, and check that the video plays and can be skipped forward.
- [ ] Log in as a student without access, and check that they can't see it.
- [ ] Upload a PDF in Study materials and download it as a student.
- [ ] The next day, open the bucket in Cloudflare and check that there is a `backups` folder.
- [ ] Delete the test lecture and PDF from the website.

## If something goes wrong

| Problem | What to check |
|---|---|
| Upload fails straight away | All four variables are in Netlify with no extra spaces, and the site was deployed again afterwards |
| Upload starts, then fails at once | The CORS policy in step 4: the website address must match exactly |
| Still fails after that | The key has Object Read & Write for this bucket, `R2_BUCKET` matches the bucket name, and the bucket isn't in a jurisdiction |
| "This type of file can't be uploaded here" | The message lists the allowed types. Save or convert the file as one of them |
| "MKV videos don't play on many phones" | In OBS, choose **File → Remux Recordings** to turn the MKV into MP4 |
| A MOV uploads but won't play | It is probably H.265 (iPhone "High Efficiency"). Convert it to MP4 (H.264) |
| "This file is too big" (videos over 2 GB) | Record at 720p, or split the lecture into parts |
| Video uploads but won't play | Record again as MP4 with H.264 video |
| A key was shared by mistake | Create a new key (step 5), update Netlify, deploy, then delete the old key in Cloudflare |

## Things to be careful about

- Don't delete or rename files inside Cloudflare. The website would still list the lecture, but it wouldn't play. Delete lectures from the website instead.
- Keep the Cloudflare card up to date, so that a failed payment doesn't interrupt the service.
- If the website's address changes, add the new address to the CORS policy.

## Sources

- [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [R2 limits](https://developers.cloudflare.com/r2/platform/limits/)
- [Getting started with R2](https://developers.cloudflare.com/r2/get-started/)
- [R2 access keys](https://developers.cloudflare.com/r2/api/tokens/)
- [R2 CORS policy](https://developers.cloudflare.com/r2/buckets/cors/)
- [Bucket location](https://developers.cloudflare.com/r2/reference/data-location/)
- [Budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/)
- [Rupee rate, September 2026 (Deccan Herald)](https://www.deccanherald.com/business/rupee-closes-unchanged-at-9589-against-us-dollar-4150798)

# 🟢 Order-Based Chat Integration Guide (Frontend)

অর্ডার পেজে এবং ইনবক্সে চ্যাট সিস্টেম ইন্টিগ্রেট করার জন্য নিচের সিম্পল ফ্লো ফলো করতে হবে। **ইউজার এবং অ্যাডমিন—উভয়ের জন্যই Order Page-এর চ্যাট ফ্লো ১০০% সেইম।**

---

### 🔗 1. Base Setup & Socket Connection
অ্যাপে লগিন করার পর সকেটের সাথে কানেক্ট করতে হবে। হেডারে ইউজারের `token` পাঠাতে হবে।

```javascript
import { io } from "socket.io-client";

const socket = io("YOUR_BACKEND_URL", {
  auth: {
    token: "Bearer YOUR_JWT_TOKEN", // Pass JWT token here
  },
});
```

---

### 🛒 2. Order Page Chat Flow (For Both User & Admin)
যখন ইউজার বা অ্যাডমিন কোনো নির্দিষ্ট **অর্ডার পেজে** গিয়ে চ্যাট বক্স ওপেন করবে:

**Step 2.1: চ্যাট হিস্ট্রি চেক করা (User & Admin উভয়ের জন্যই)**
অর্ডার পেজ লোড হলেই `orderId` দিয়ে চ্যাট হিস্ট্রি চেক করতে হবে।
- **API Endpoint:** `GET {{baseUrl}}/chats/conversations/{{orderId}}`
- **নোট:** এই একটা API-ই ইউজার এবং অ্যাডমিন দুজনের জন্যই কাজ করবে! অ্যাডমিন যদি কোনো অর্ডারের বিস্তারিত পেজে যায়, তবে সেও এই API কল করে ওই নির্দিষ্ট অর্ডারের চ্যাট হিস্ট্রি দেখতে ও রিপ্লাই করতে পারবে। 
- **Response:** 
  - যদি আগে কথা হয়ে থাকে, তবে `conversation` অবজেক্ট রিটার্ন করবে।
  - যদি একদম নতুন চ্যাট হয়, তবে `null` রিটার্ন করবে।

**Step 2.2: সকেট রুমে জয়েন করা (যদি চ্যাট আগে থেকে থাকে)**
যদি `Step 2.1` এ ডাটা পাওয়া যায়, তবে সেই `conversation.id` দিয়ে সকেট রুমে জয়েন করতে হবে।
```javascript
socket.emit("join_conversation", { conversationId: "THE_CONVERSATION_ID" });
```

**Step 2.3: মেসেজ হিস্ট্রি লোড করা (যদি চ্যাট আগে থেকে থাকে)**
```http
GET {{baseUrl}}/chats/conversations/{{conversationId}}/messages?page=1&limit=20
```

**Step 2.4: মেসেজ সেন্ড করা (`send_message` Event)**
অর্ডার পেজ থেকে মেসেজ সেন্ড করার সময় ২টা সিনারিও হতে পারে:

- **Scenario A (প্রথম মেসেজ):** যদি আগে কোনো চ্যাট না হয়ে থাকে (Step 2.1 এ null আসে), তবে শুধু `orderId` পাঠাতে হবে। ব্যাকএন্ড অটোমেটিক্যালি কনভারসেশন ক্রিয়েট করে নিবে!
  ```javascript
  socket.emit("send_message", { 
    orderId: "THE_ORDER_ID", 
    content: "Hello, what is the status of my order?" 
  });
  ```
- **Scenario B (চলমান চ্যাট):** যদি আগে থেকেই চ্যাট থাকে, তবে `conversationId` দিয়ে পাঠাতে হবে।
  ```javascript
  socket.emit("send_message", { 
    conversationId: "THE_CONVERSATION_ID", 
    content: "Thank you for the update!" 
  });
  ```

---

### 🛡️ 3. Inbox/Support Page Flow (Admin Only)
অ্যাডমিন যখন সাপোর্ট ইনবক্স বা মেসেজ লিস্ট পেজে যাবে:

**Step 3.1: সব চ্যাটের লিস্ট আনা**
- **API Endpoint:** `GET {{baseUrl}}/chats/conversations`
- **Response:** সব কনভারসেশনের লিস্ট আসবে। এর ভেতর `order` এর ডিটেইলস এবং `unreadCount` ও পপুলেট করা থাকবে, যা দিয়ে ইনবক্স লিস্ট খুব সুন্দর করে ডিজাইন করা যাবে।

**Step 3.2: ইনবক্স থেকে কোনো চ্যাটে ক্লিক করলে**
অ্যাডমিন লিস্ট থেকে কোনো চ্যাটে ক্লিক করলে, সেইম ভাবে `join_conversation` ইভেন্ট কল করতে হবে এবং ঐ `conversationId` এর মেসেজ হিস্ট্রি ফেচ করতে হবে। মেসেজ সেন্ড করার সময় `conversationId` ব্যবহার করতে হবে।

**Step 3.3: Global Admin Notifications**
অ্যাডমিন প্যানেলে যেকোনো পেজে থাকাকালীন নতুন মেসেজের লাইভ নোটিফিকেশন পাওয়ার জন্য সকেটে নিচের ইভেন্টটি লিসেন করতে হবে:
```javascript
socket.on("admin_new_message", (message) => {
  // Show toast notification or update unread badge
});
```

---

### ⚡ 4. Common Socket Events (Must Have)
যেকোনো চ্যাট বক্স ওপেন থাকলে নিচের ইভেন্টগুলো লিসেন/এমিট করতে হবে:

**১. লাইভ মেসেজ রিসিভ করা:**
```javascript
socket.on("new_message", (message) => {
  // Append new message to chat UI
});
```

**২. মেসেজ Read/Seen করা:**
চ্যাট বক্সে ঢুকলে বা নতুন মেসেজ আসলে তা Seen করার জন্য:
```javascript
socket.emit("mark_read", { conversationId: "THE_CONVERSATION_ID" });
```

**৩. টাইপিং ইন্ডিকেটর:**
```javascript
// Start typing
socket.emit("typing", { conversationId: "THE_CONVERSATION_ID" });

// Stop typing
socket.emit("stop_typing", { conversationId: "THE_CONVERSATION_ID" });

// Listen to other user's typing
socket.on("typing", ({ userId }) => { /* Show typing animation */ });
socket.on("stop_typing", ({ userId }) => { /* Hide typing animation */ });
```

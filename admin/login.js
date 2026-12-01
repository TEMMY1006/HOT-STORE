
const loginForm = document.getElementById("loginForm");
const message = document.getElementById("message");
const loginBtn = document.getElementById("loginBtn");

loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    loginBtn.disabled = true;
    loginBtn.textContent = "Logging in...";
    message.textContent = "";

    try {
        const response = await fetch(
            "http://localhost:3000/api/admin/login",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    username,
                    password
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Login failed.");
        }

        sessionStorage.setItem("adminToken", data.token);

        message.style.color = "green";
        message.textContent = "Login successful!";

        window.location.href = "index.html";

    } catch (error) {
        message.style.color = "red";
        message.textContent = error.message;
    } finally {
        loginBtn.disabled = false;
        loginBtn.textContent = "Login to Dashboard";
    }
});

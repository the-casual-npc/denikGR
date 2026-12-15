// auth.js
const auth = firebase.auth();

// 1. Array of master administrator/editor account emails
const ADMIN_EMAILS = [
    "matochakareljr@gmail.com",
    "casual.npc.guy@gmail.com",
    "adam.zahor@icloud.com"
];

// Modal DOM Access Selectors
const authOverlay = document.getElementById('authOverlay');
const nicknameGroup = document.getElementById('nicknameFormGroup');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const tabLogin = document.getElementById('tabLogin');
const tabRegister = document.getElementById('tabRegister');

// Base Modal Toggles (Delegated checking since DOM contents modify dynamically)
document.addEventListener('click', (e) => {
    // Open login modal
    if (e.target && e.target.id === 'openAuthBtn') {
        authOverlay.classList.add('active');
    }
    // Close login modal via button
    if (e.target && e.target.id === 'closeAuthBtn') {
        authOverlay.classList.remove('active');
    }
    // Close login modal via overlay background click
    if (e.target === authOverlay) {
        authOverlay.classList.remove('active');
    }
    
    // Dropdown structural click mechanics
    const userMenuBtn = document.getElementById('userMenuBtn');
    const userDropdown = document.getElementById('userDropdown');
    
    if (userMenuBtn && userDropdown) {
        if (userMenuBtn.contains(e.target)) {
            userDropdown.classList.toggle('open');
        } else if (!userDropdown.contains(e.target)) {
            // Close dropdown if clicking anywhere outside of it
            userDropdown.classList.remove('open');
        }
    }
});

// Client Tab Interceptor Mechanics
function switchAuthTab(mode) {
    const nicknameInput = document.getElementById('authNickname');
    clearAuthError(); // Clear any existing errors when switching tabs

    if (mode === 'login') {
        tabLogin.classList.add('active');
        tabRegister.classList.remove('active');
        nicknameGroup.classList.remove('show');
        if (nicknameInput) nicknameInput.removeAttribute('required');
        authSubmitBtn.innerText = 'Přihlásit se';
    } else if (mode === 'register') {
        tabRegister.classList.add('active');
        tabLogin.classList.remove('active');
        nicknameGroup.classList.add('show');
        if (nicknameInput) nicknameInput.setAttribute('required', '');
        authSubmitBtn.innerText = 'Vytvořit účet';
    }
}

// Generic form submission handler
document.getElementById('authForm').addEventListener('submit', function(e) {
    e.preventDefault();
    clearAuthError();
    
    const email = document.getElementById('authEmail').value;
    const password = document.getElementById('authPassword').value;
    const nickname = document.getElementById('authNickname').value;
    const isRegisterMode = document.getElementById('tabRegister').classList.contains('active');
    
    if (isRegisterMode) {
        auth.createUserWithEmailAndPassword(email, password)
            .then((userCredential) => {
                const user = userCredential.user;
                // Update authentication profile display name
                return user.updateProfile({ displayName: nickname }).then(() => user);
            })
            .then((user) => {
                // Save nickname to Firestore users collection automatically on registration
                return db.collection("users").doc(user.uid).set({
                    nickname: nickname
                });
            })
            .then(() => {
                // Success: Smoothly close modal without primitive alerts
                closeAuthModalAndReset();
            })
            .catch((error) => { handleAuthError(error); });
    } else {
        auth.signInWithEmailAndPassword(email, password)
            .then(() => {
                // Success: Smoothly close modal without primitive alerts
                closeAuthModalAndReset();
            })
            .catch((error) => { handleAuthError(error); });
    }
});

// Setup Google Authentication Identity Provider
const googleProvider = new firebase.auth.GoogleAuthProvider();
const googleBtn = document.querySelector('.google-auth-btn');
if (googleBtn) {
    googleBtn.addEventListener('click', function() {
        clearAuthError();
        auth.signInWithPopup(googleProvider)
            .then((result) => {
                const user = result.user;
                // Backfill users collection if Google user logs in for the first time
                return db.collection("users").doc(user.uid).get().then((doc) => {
                    if (!doc.exists) {
                        return db.collection("users").doc(user.uid).set({
                            nickname: user.displayName || user.email.split('@')[0]
                        });
                    }
                });
            })
            .then(() => {
                // Success: Smoothly close modal without primitive alerts
                closeAuthModalAndReset();
            })
            .catch((error) => { handleAuthError(error); });
    });
}

// Fixed function: Uses user.uid to match database entries
async function fetchUserNicknameOverride(uid) {
    if (!uid) return null;
    try {
        const userDoc = await db.collection("users").doc(uid).get();
        if (userDoc.exists && userDoc.data().nickname) {
            return userDoc.data().nickname;
        }
    } catch (err) {
        console.error("Failed to read user nickname override:", err);
    }
    return null;
}

// Reads the nickname + profile picture shown in the navbar from users/<uid>
async function fetchUserMenuProfile(uid) {
    try {
        const userDoc = await db.collection("users").doc(uid).get();
        if (userDoc.exists) {
            const data = userDoc.data();
            return { nickname: data.nickname || '', photoURL: data.photoURL || '' };
        }
    } catch (err) {
        console.error("Failed to read user profile for the navbar:", err);
    }
    return { nickname: '', photoURL: '' };
}

const USER_AVATAR_FALLBACK_SVG = `
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5z"/>
    </svg>`;

// Fills the round navbar button with the profile picture (or the silhouette) and the name.
// Also called by profile.js after saving the profile, so the navbar updates without a reload.
function updateUserMenuButton(photoURL, nickname) {
    const btn = document.getElementById('userMenuBtn');
    if (!btn) return;

    const avatar = btn.querySelector('.user-avatar');
    avatar.innerHTML = '';
    if (photoURL) {
        const img = document.createElement('img');
        img.src = photoURL;
        img.alt = '';
        img.addEventListener('error', () => { avatar.innerHTML = USER_AVATAR_FALLBACK_SVG; });
        avatar.appendChild(img);
    } else {
        avatar.innerHTML = USER_AVATAR_FALLBACK_SVG;
    }

    btn.querySelector('.user-menu-name').textContent = nickname;
    btn.title = nickname;
    btn.setAttribute('aria-label', `Uživatelské menu: ${nickname}`);

    const dropdownName = document.getElementById('userDropdownName');
    if (dropdownName) dropdownName.textContent = nickname;
}

// Global Session Monitor Tracker Hook (Dynamic Dropdown Generator)
auth.onAuthStateChanged((user) => {
    // Added 'async' to this arrow function so it can safely resolve await inside!
    setTimeout(async () => {
        const authWrapper = document.getElementById('authWrapper');
        if (!authWrapper) return;
        
        if (user) {
            // 1. Core fallback baseline
            let finalNameToShow = user.displayName || user.email.split('@')[0];

            // 2. Fetch custom nickname override + profile picture from Firestore using user.uid
            const menuProfile = await fetchUserMenuProfile(user.uid);
            if (menuProfile.nickname) {
                finalNameToShow = menuProfile.nickname;
            }

            // Check if the authenticated email exists inside our ADMIN_EMAILS array
            const isUserAdmin = user.email && ADMIN_EMAILS.map(e => e.toLowerCase()).includes(user.email.toLowerCase());
            
            // Generate a feature-rich dropdown layout panel inside the navbar wrapper
            // The name is filled in below with textContent (never injected as HTML)
            authWrapper.innerHTML = `
                <button id="userMenuBtn" class="user-avatar-btn" type="button" aria-haspopup="true">
                    <span class="user-avatar"></span>
                    <span class="user-menu-name"></span>
                </button>
                <div id="userDropdown" class="user-dropdown-menu">
                    <div id="userDropdownName" class="user-dropdown-name"></div>
                    <a href="profile.html" class="user-dropdown-item">Upravit Profil</a>
                    
                    ${isUserAdmin ? `<a href="editor.html" class="user-dropdown-item" style="color: var(--link-hover);">Editor</a>` : ''}
                    
                    <button id="logoutBtn" class="user-dropdown-item logout-item">Odhlásit se</button>
                </div>
            `;
            updateUserMenuButton(menuProfile.photoURL, finalNameToShow);
            
            // Explicitly attach action callback hook onto generated log-out button link element
            document.getElementById('logoutBtn').addEventListener('click', () => {
                auth.signOut().then(() => {
                    window.location.reload();
                });
            });
            
        } else {
            // Fallback UI reset to primitive action button triggers if user session vanishes
            authWrapper.innerHTML = `<button id="openAuthBtn" class="login-trigger-btn">Přihlásit se</button>`;
        }
    }, 50);
});

// Clean overlay form structures
function closeAuthModalAndReset() {
    authOverlay.classList.remove('active');
    document.getElementById('authForm').reset();
    clearAuthError();
}

// Helper to inject error messages inline inside the modal
function displayInlineError(msg) {
    let errorContainer = document.getElementById('authErrorMsg');
    
    // Create the error element dynamically if it doesn't exist yet
    if (!errorContainer) {
        errorContainer = document.createElement('div');
        errorContainer.id = 'authErrorMsg';
        errorContainer.style.color = '#e04a4a';
        errorContainer.style.fontSize = '0.85rem';
        errorContainer.style.fontWeight = '600';
        errorContainer.style.marginTop = '15px';
        errorContainer.style.textAlign = 'center';
        
        // Inject right above the form fields or container bottom
        const form = document.getElementById('authForm');
        if (form) {
            form.appendChild(errorContainer);
        }
    }
    errorContainer.innerText = msg;
}

// Helper to clear errors
function clearAuthError() {
    const errorContainer = document.getElementById('authErrorMsg');
    if (errorContainer) {
        errorContainer.innerText = '';
    }
}

// Friendly localization handler for typical Firebase structural exceptions
function handleAuthError(error) {
    console.error("Auth Error Code:", error.code, error.message);
    switch (error.code) {
        case 'auth/email-already-in-use':
            displayInlineError('Tento e-mail už používá jiný účet.');
            break;
        case 'auth/weak-password':
            displayInlineError('Heslo je příliš slabé. Zvolte alespoň 6 znaků.');
            break;
        case 'auth/wrong-password':
        case 'auth/user-not-found':
            displayInlineError('Nesprávný e-mail nebo heslo.');
            break;
        case 'auth/invalid-email':
            displayInlineError('Zadaná e-mailová adresa nemá správný formát.');
            break;
        default:
            displayInlineError(`Chyba: ${error.message}`);
    }
}
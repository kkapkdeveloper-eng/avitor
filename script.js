// --- DOM ELEMENTS ---
const registrationOverlay = document.getElementById('registrationOverlay');
const usernameInput = document.getElementById('usernameInput');
const phoneInput = document.getElementById('phoneInput');
const emailInput = document.getElementById('emailInput');
const passwordInput = document.getElementById('passwordInput');
const refInput = document.getElementById('refInput');
const registerButton = document.getElementById('registerButton');
const authTitle = document.getElementById('authTitle');
const authSubtitle = document.getElementById('authSubtitle');
const authSwitchLabel = document.getElementById('authSwitchLabel');
const authSwitchBtn = document.getElementById('authSwitchBtn');
const appContainer = document.querySelector('.app-container');
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const balanceDisplay = document.getElementById('balanceDisplay');
const multiplierDisplay = document.getElementById('multiplierDisplay');
const crashMessage = document.getElementById('crashMessage');
const actionButton = document.getElementById('actionButton');
const betInput = document.getElementById('betInput');
const historyBar = document.getElementById('historyBar');
const logoDiv = document.querySelector('.logo');
const profileButton = document.getElementById('profileButton');
const profileOverlay = document.getElementById('profileOverlay');
const closeProfileBtn = document.getElementById('closeProfileBtn');
const pName = document.getElementById('pName');
const pPhone = document.getElementById('pPhone');
const pEmail = document.getElementById('pEmail');
const pRefCode = document.getElementById('pRefCode');
const btnDeposit = document.getElementById('btnDeposit');
const btnWithdraw = document.getElementById('btnWithdraw');
const btnHistory = document.getElementById('btnHistory');
const btnRefer = document.getElementById('btnRefer');
const btnSwitchAccount = document.getElementById('btnSwitchAccount');
const historyOverlay = document.getElementById('historyOverlay');
const historyList = document.getElementById('historyList');
const closeHistoryBtn = document.getElementById('closeHistoryBtn');
const walletOverlay = document.getElementById('walletOverlay');
const walletTitle = document.getElementById('walletTitle');
const walletUpiId = document.getElementById('walletUpiId');
const walletAmount = document.getElementById('walletAmount');
const walletConfirmBtn = document.getElementById('walletConfirmBtn');
const walletCancelBtn = document.getElementById('walletCancelBtn');
const walletError = document.getElementById('walletError');
const liveBetsTableBody = document.getElementById('liveBetsTableBody');
const paymentLinks = document.getElementById('paymentLinks');
const paymentOverlay = document.getElementById('paymentOverlay');
const paymentAmountLabel = document.getElementById('paymentAmountLabel');
const paymentMethodInfo = document.getElementById('paymentMethodInfo');
const paymentProceedBtn = document.getElementById('paymentProceedBtn');
const paymentVerifyBtn = document.getElementById('paymentVerifyBtn');
const paymentCancelBtn = document.getElementById('paymentCancelBtn');
const paymentPackages = document.getElementById('paymentPackages');
const paymentReferenceInput = document.getElementById('paymentReferenceInput');
const paymentStatus = document.getElementById('paymentStatus');
const statusPopup = document.getElementById('statusPopup');
const statusPopupMessage = document.getElementById('statusPopupMessage');

// Game State
let accountType = 'demo';
let realBalance = 0.00;
let demoBalance = 10000.00;
let balance = demoBalance;
let myBet = 0;
let nextRoundBet = 0;
let hasBet = false;
let isCashedOut = false;
let lastProcessedRoundId = 0;
let lastHistoryRoundId = 0;
let crashPointForCurrentRound = 1.0;
let liveBets = [];
let fakeLiveBets = [];
let sharedRealBets = [];
let isRoundSetup = false;
let consecutiveLosses = 0;
let pendingDepositAmount = 0;
let selectedPaymentPackage = null;
let totalVerifiedDeposit = 0;
let statusPopupTimer = null;
let userHistoryLog = [];
const realRoundCrashPoints = {};

// Dynamic Round State
let currentRoundId = 1;
let currentRoundStartTime = Date.now();
let isCrashed = false;
let crashTimestamp = 0;

const WAIT_DURATION = 4000;   // 4 seconds betting time
const REAL_CRASH_HOLD_DURATION = 3000;
const REAL_MAX_CRASH_POINT = 20.0;
let currentWalletAction = '';
let sharedGameState = null;
let sharedServerOffset = 0;
let sharedGameSyncInFlight = false;
let authMode = 'signup';

// Canvas Settings
let width, height;
const chartMarkerImage = new Image();
let isChartMarkerReady = false;
const roundMusic = new Audio('assets/audio/game-start.mp3');
const crashBlastSound = new Audio('assets/audio/crash-blast.mp3');
let isRoundMusicPlaying = false;
let isRoundMusicStarting = false;
let isAudioUnlocked = false;

function resizeCanvas() {
    width = canvas.parentElement.clientWidth;
    height = canvas.parentElement.clientHeight;
    canvas.width = width;
    canvas.height = height;
}

// --- GAME LOGIC ---
const MIN_BET = 5;
const MIN_WITHDRAWAL = 1000;
const MIN_DEPOSIT_TO_UNLOCK_WITHDRAW = 2000;
const GAME_STATE_API = '/api/game/state';
const LIVE_BETS_API = '/api/game/live-bets';
const USER_SYNC_API = '/api/users/sync';
const PAYMENT_CONFIG_API = '/api/payments/config';
const PAYMENT_ORDER_API = '/api/payments/order';
const PAYMENT_COMPLETE_API = '/api/payments/complete';
const PAYMENT_VERIFY_API = '/api/payments/verify';
const AUTH_SIGNUP_API = '/api/auth/signup';
const AUTH_LOGIN_API = '/api/auth/login';
const AUTH_LOGOUT_API = '/api/auth/logout';
const CHART_MARKER_GIF = 'assets/images/chart-marker.gif';
const CHART_MARKER_SIZE = 42;
const RAZORPAY_PACKAGES = [
    { id: 'pkg_100', payAmount: 100, bonus: 10, creditAmount: 110, link: 'https://rzp.io/rzp/4j8ORk3B' },
    { id: 'pkg_150', payAmount: 150, bonus: 50, creditAmount: 200, link: 'https://rzp.io/rzp/pCPdabC2' },
    { id: 'pkg_200', payAmount: 200, bonus: 100, creditAmount: 300, link: 'https://rzp.io/rzp/4rOxNu7I' },
    { id: 'pkg_500', payAmount: 500, bonus: 250, creditAmount: 750, link: 'https://rzp.io/rzp/SmrzVHJ' },
    { id: 'pkg_1000', payAmount: 1000, bonus: 500, creditAmount: 1500, link: 'https://rzp.io/rzp/g63VSSi' },
    { id: 'pkg_2000', payAmount: 2000, bonus: 1000, creditAmount: 3000, link: 'https://rzp.io/rzp/k5M3w2I' },
    { id: 'pkg_5000', payAmount: 5000, bonus: 2500, creditAmount: 7500, link: 'https://rzp.io/rzp/oB1g1QWm' }
];

chartMarkerImage.src = CHART_MARKER_GIF;
chartMarkerImage.onload = () => {
    isChartMarkerReady = true;
};
chartMarkerImage.onerror = () => {
    isChartMarkerReady = false;
};

function showStatusPopup(message, duration = 2600) {
    if (!statusPopup || !statusPopupMessage) return;

    statusPopupMessage.textContent = message;
    statusPopup.classList.remove('hidden');

    if (statusPopupTimer) {
        clearTimeout(statusPopupTimer);
    }

    statusPopupTimer = setTimeout(() => {
        statusPopup.classList.add('hidden');
    }, duration);
}

function hasWithdrawUnlocked() {
    return totalVerifiedDeposit >= MIN_DEPOSIT_TO_UNLOCK_WITHDRAW;
}

function getUserIdentityKey() {
    const phone = (localStorage.getItem('aviator_phone') || '').trim();
    const email = (localStorage.getItem('aviator_email') || '').trim().toLowerCase();
    const username = (localStorage.getItem('aviator_username') || 'guest').trim().toLowerCase();

    if (phone) return `phone_${phone}`;
    if (email) return `email_${email}`;
    return `user_${username}`;
}

function getHistoryStorageKey() {
    return `aviator_history_${getUserIdentityKey()}`;
}

function getLegacyHistoryStorageKey() {
    const username = localStorage.getItem('aviator_username') || 'guest';
    return `aviator_history_${username}`;
}

function resetStoredAccount() {
    [
        'aviator_username',
        'aviator_phone',
        'aviator_email',
        'aviator_balance',
        'aviator_total_verified_deposit',
        'aviator_demo_balance',
        'aviator_own_ref_code'
    ].forEach((key) => localStorage.removeItem(key));
}

function setAuthMode(mode) {
    authMode = mode;
    const isLogin = authMode === 'login';

    authTitle.textContent = isLogin ? 'Login to AVIATOR PRO!' : 'Welcome to AVIATOR PRO!';
    authSubtitle.textContent = isLogin
        ? 'Username ya phone number aur password se login karein.'
        : 'Username, phone aur password se account banayein. Email optional hai.';
    registerButton.textContent = isLogin ? 'Login' : 'Start Playing';
    usernameInput.classList.toggle('hidden', isLogin);
    phoneInput.classList.toggle('hidden', isLogin);
    refInput.classList.toggle('hidden', isLogin);
    emailInput.placeholder = isLogin ? 'Username or Phone Number' : 'Email ID (Optional)';
    authSwitchLabel.textContent = isLogin ? "Don't have an account?" : 'Already have an account?';
    authSwitchBtn.textContent = isLogin ? 'Sign Up' : 'Login';
}

function applyAuthenticatedUser(user) {
    localStorage.setItem('aviator_username', user.username || '');
    localStorage.setItem('aviator_phone', user.phone || '');
    localStorage.setItem('aviator_email', user.email || '');
    localStorage.setItem('aviator_balance', Number(user.realBalance) || 0);
    localStorage.setItem('aviator_total_verified_deposit', Number(user.totalVerifiedDeposit) || 0);

    if (!localStorage.getItem('aviator_own_ref_code') && user.username) {
        localStorage.setItem('aviator_own_ref_code', generateReferralCode(user.username));
    }
}

function getUserProfilePayload() {
    return {
        username: localStorage.getItem('aviator_username') || '',
        phone: localStorage.getItem('aviator_phone') || '',
        email: localStorage.getItem('aviator_email') || ''
    };
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function loadUserHistory() {
    try {
        const historyKey = getHistoryStorageKey();
        const savedHistory = localStorage.getItem(historyKey);
        const legacyHistory = localStorage.getItem(getLegacyHistoryStorageKey());
        const historySource = savedHistory || legacyHistory;

        userHistoryLog = historySource ? JSON.parse(historySource) : [];
        if (!Array.isArray(userHistoryLog)) {
            userHistoryLog = [];
        }

        if (!savedHistory && legacyHistory) {
            localStorage.setItem(historyKey, JSON.stringify(userHistoryLog.slice(0, 500)));
        }
    } catch (error) {
        userHistoryLog = [];
    }
}

function saveUserHistory() {
    localStorage.setItem(getHistoryStorageKey(), JSON.stringify(userHistoryLog.slice(0, 500)));
}

function renderUserHistory() {
    if (!historyList) return;

    if (!userHistoryLog.length) {
        historyList.innerHTML = '<div class="history-empty">Abhi tak koi history available nahi hai.</div>';
        return;
    }

    historyList.innerHTML = userHistoryLog.map((entry) => `
        <div class="history-log-item">
            <div class="history-log-top">
                <span class="history-log-type ${escapeHtml(entry.type)}">${escapeHtml(entry.type)}</span>
                <span class="history-log-time">${escapeHtml(entry.time)}</span>
            </div>
            <div class="history-log-title">${escapeHtml(entry.title)}</div>
            <div class="history-log-detail">${escapeHtml(entry.detail)}</div>
        </div>
    `).join('');
}

function recordUserHistory(type, title, detail) {
    userHistoryLog.unshift({
        type,
        title,
        detail,
        time: new Date().toLocaleString('en-IN')
    });
    userHistoryLog = userHistoryLog.slice(0, 500);
    saveUserHistory();
    renderUserHistory();
}

function rebuildLiveBets() {
    liveBets = [...fakeLiveBets, ...sharedRealBets];
    renderLiveBets();
}

async function refreshSharedLiveBets() {
    try {
        const response = await fetch(LIVE_BETS_API);
        if (!response.ok) {
            return;
        }

        const result = await response.json();
        if (!result.ok || !Array.isArray(result.bets)) {
            return;
        }

        sharedRealBets = result.bets.map((bet) => ({
            name: bet.name,
            amount: Number(bet.amount) || 0,
            target: null,
            cashedOut: Boolean(bet.cashedOut),
            cashoutMult: Number(bet.cashoutMult) || 0,
            profit: Number(bet.profit) || 0,
            isRealUser: true
        }));
        rebuildLiveBets();
    } catch (error) {
        // Shared live bets fail hone par bots aur local UI ko chalne dein.
    }
}

async function syncLiveBetAction(action, payload = {}) {
    const username = localStorage.getItem('aviator_username') || '';
    if (!username || accountType !== 'real') {
        return;
    }

    try {
        const response = await fetch(LIVE_BETS_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action,
                username,
                ...payload
            })
        });

        if (!response.ok) {
            return;
        }

        const result = await response.json();
        if (!result.ok || !Array.isArray(result.bets)) {
            return;
        }

        sharedRealBets = result.bets.map((bet) => ({
            name: bet.name,
            amount: Number(bet.amount) || 0,
            target: null,
            cashedOut: Boolean(bet.cashedOut),
            cashoutMult: Number(bet.cashoutMult) || 0,
            profit: Number(bet.profit) || 0,
            isRealUser: true
        }));
        rebuildLiveBets();
    } catch (error) {
        // Sync failure ko silent rakhein, gameplay block na ho.
    }
}

async function syncSharedGameState() {
    if (sharedGameSyncInFlight) return;
    sharedGameSyncInFlight = true;

    try {
        const startedAt = Date.now();
        const response = await fetch(GAME_STATE_API);
        if (!response.ok) {
            return;
        }

        const result = await response.json();
        if (!result.ok || !result.state) {
            return;
        }

        const receivedAt = Date.now();
        const estimatedServerNow = Number(result.state.serverNow) + ((receivedAt - startedAt) / 2);
        sharedServerOffset = estimatedServerNow - receivedAt;
        sharedGameState = result.state;
    } catch (error) {
        // Shared chart sync fail hone par game ko stop na karein.
    } finally {
        sharedGameSyncInFlight = false;
    }
}

async function syncUserAccount() {
    const userProfile = getUserProfilePayload();
    if (!userProfile.username) return;

    try {
        const response = await fetch(USER_SYNC_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(userProfile)
        });

        if (!response.ok) {
            return;
        }

        const result = await response.json();
        if (!result.ok || !result.user) {
            return;
        }

        realBalance = Number(result.user.realBalance) || 0;
        totalVerifiedDeposit = Number(result.user.totalVerifiedDeposit) || 0;
        localStorage.setItem('aviator_balance', realBalance);
        localStorage.setItem('aviator_total_verified_deposit', totalVerifiedDeposit);

        if (accountType === 'real') {
            balance = realBalance;
            updateBalance();
        }
    } catch (error) {
        // Local mode me game chalne de, sync fail hone par block na karein.
    }
}

roundMusic.loop = true;
roundMusic.preload = 'auto';
crashBlastSound.preload = 'auto';
roundMusic.volume = 0.6;
crashBlastSound.volume = 1;

function unlockGameAudio() {
    if (isAudioUnlocked) return;

    const unlockPromises = [roundMusic, crashBlastSound].map((audio) => {
        audio.muted = true;
        audio.currentTime = 0;
        const playPromise = audio.play();

        if (playPromise && typeof playPromise.then === 'function') {
            return playPromise.then(() => {
                audio.pause();
                audio.currentTime = 0;
                audio.muted = false;
            }).catch(() => {
                audio.muted = false;
            });
        }

        audio.pause();
        audio.currentTime = 0;
        audio.muted = false;
        return Promise.resolve();
    });

    Promise.allSettled(unlockPromises).finally(() => {
        isAudioUnlocked = true;
    });
}

function playRoundMusic() {
    if (!isAudioUnlocked || isRoundMusicPlaying || isRoundMusicStarting) return;

    isRoundMusicStarting = true;
    const playPromise = roundMusic.play();
    if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.then(() => {
            isRoundMusicPlaying = true;
            isRoundMusicStarting = false;
        }).catch(() => {
            isRoundMusicPlaying = false;
            isRoundMusicStarting = false;
        });
        return;
    }

    isRoundMusicPlaying = true;
    isRoundMusicStarting = false;
}

function stopRoundMusic() {
    if (!isRoundMusicPlaying && !isRoundMusicStarting && roundMusic.paused) return;

    roundMusic.pause();
    roundMusic.currentTime = 0;
    isRoundMusicPlaying = false;
    isRoundMusicStarting = false;
}

function playCrashBlastSound() {
    crashBlastSound.pause();
    crashBlastSound.currentTime = 0;

    const playPromise = crashBlastSound.play();
    if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
    }
}

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    const username = localStorage.getItem('aviator_username');
    if (username) {
        initializeGame(username);
    } else {
        // Show registration form if no user is found
        setAuthMode('signup');
        appContainer.classList.add('hidden');
        registrationOverlay.classList.remove('hidden');
    }
});

document.addEventListener('pointerdown', unlockGameAudio, { once: true });
document.addEventListener('keydown', unlockGameAudio, { once: true });

authSwitchBtn.addEventListener('click', () => {
    setAuthMode(authMode === 'signup' ? 'login' : 'signup');
});

registerButton.addEventListener('click', async () => {
    unlockGameAudio();
    const username = usernameInput.value.trim();
    const phone = phoneInput.value.trim();
    const email = emailInput.value.trim();
    const password = passwordInput.value.trim();
    const refCode = refInput.value.trim();

    if (authMode === 'signup' && password.length < 6) {
        alert('Password kam se kam 6 characters ka hona chahiye.');
        return;
    }

    if (authMode === 'login' || password) {
        try {
            let response;
            if (authMode === 'signup') {
                response = await fetch(AUTH_SIGNUP_API, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, phone, email, password, refCode })
                });
            } else {
                response = await fetch(AUTH_LOGIN_API, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
            }

        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.ok || !result.user) {
            alert(result?.message || 'Authentication failed.');
            return;
        }

            applyAuthenticatedUser(result.user);
            initializeGame(result.user.username);
            return;
        } catch (error) {
            alert('Auth request server tak nahi pahunchi. `npm start` chalao aur app ko http://localhost:3000 se kholo.');
            return;
        }
    }

    if (username.length < 3) {
        alert('Please enter a name with at least 3 characters.');
        return;
    }
    if (phone.length < 10) {
        alert('Please enter a valid phone number.');
        return;
    }
    if (!email.includes('@')) {
        alert('Please enter a valid email address.');
        return;
    }

    localStorage.setItem('aviator_username', username);
    localStorage.setItem('aviator_phone', phone);
    localStorage.setItem('aviator_email', email);

    // Generate a unique referral code for this new user
    const myUniqueCode = generateReferralCode(username);
    localStorage.setItem('aviator_own_ref_code', myUniqueCode);

    // Check if user entered a referral code (Bonus Logic)
    if (refCode.length > 0) {
        // Give 10 Rs Real Balance Bonus
        localStorage.setItem('aviator_balance', 10);
        alert(`Referral Code "${refCode}" Applied! You received ₹10 Real Balance.`);
    }

    initializeGame(username);
});

function initializeGame(username) {
    registrationOverlay.classList.add('hidden');
    appContainer.classList.remove('hidden');
    // logoDiv.textContent = `Aviator 100% win`; // This is now set in HTML
    profileButton.textContent = username[0];
    // Load Balance
    const savedReal = localStorage.getItem('aviator_balance');
    if (savedReal) {
        realBalance = parseFloat(savedReal);
    } else {
        realBalance = 0.00;
        localStorage.setItem('aviator_balance', 0);
    }

    const savedVerifiedDeposit = localStorage.getItem('aviator_total_verified_deposit');
    totalVerifiedDeposit = savedVerifiedDeposit ? parseFloat(savedVerifiedDeposit) || 0 : 0;
    loadUserHistory();
    renderUserHistory();
    syncSharedGameState();
    setInterval(syncSharedGameState, 2000);
    refreshSharedLiveBets();
    setInterval(refreshSharedLiveBets, 1800);
    syncUserAccount();
    
    // Ensure user has a referral code (for existing users)
    if (!localStorage.getItem('aviator_own_ref_code')) {
        localStorage.setItem('aviator_own_ref_code', generateReferralCode(username));
    }
    
    const savedDemo = localStorage.getItem('aviator_demo_balance');
    if (savedDemo) demoBalance = parseFloat(savedDemo);

    accountType = 'demo';
    balance = demoBalance;
    createAccountSwitcher();

    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();
    updateBalance();
    actionButton.addEventListener('click', () => {
        unlockGameAudio();
        handleActionButtonClick();
    });

    // Profile Button Logic
    profileButton.addEventListener('click', () => {
        pName.textContent = localStorage.getItem('aviator_username') || 'N/A';
        pPhone.textContent = localStorage.getItem('aviator_phone') || 'N/A';
        pEmail.textContent = localStorage.getItem('aviator_email') || 'N/A';
        pRefCode.textContent = localStorage.getItem('aviator_own_ref_code') || 'N/A';
        profileOverlay.classList.remove('hidden');
    });

    // Close Profile Logic
    closeProfileBtn.addEventListener('click', () => {
        profileOverlay.classList.add('hidden');
    });

    // Wallet Logic
    btnDeposit.addEventListener('click', () => openPaymentWindow());
    btnWithdraw.addEventListener('click', () => openWalletModal('withdraw'));
    btnHistory.addEventListener('click', () => {
        renderUserHistory();
        profileOverlay.classList.add('hidden');
        historyOverlay.classList.remove('hidden');
    });
    
    // Refer Button Logic
    btnRefer.addEventListener('click', () => {
        const code = localStorage.getItem('aviator_own_ref_code');
        if (code) {
            navigator.clipboard.writeText(code).then(() => {
                alert(`Referral Code "${code}" Copied!\nShare this with your friends to earn rewards.`);
            }).catch(() => {
                prompt("Copy your Referral Code:", code);
            });
        }
    });

    btnSwitchAccount.addEventListener('click', () => {
        if (!window.confirm('Current account se logout karke naya account banana hai?')) {
            return;
        }

        fetch(AUTH_LOGOUT_API, { method: 'POST' }).catch(() => {});
        resetStoredAccount();
        window.location.reload();
    });
    
    walletCancelBtn.addEventListener('click', () => {
        walletOverlay.classList.add('hidden');
        profileOverlay.classList.remove('hidden'); // Go back to profile
    });

    closeHistoryBtn.addEventListener('click', () => {
        historyOverlay.classList.add('hidden');
        profileOverlay.classList.remove('hidden');
    });

    walletConfirmBtn.addEventListener('click', () => {
        const amount = parseFloat(walletAmount.value);
        if (isNaN(amount) || amount <= 0) {
            walletError.textContent = 'Please enter a valid amount';
            return;
        }

        if (currentWalletAction === 'deposit') {
            pendingDepositAmount = amount;
            openPaymentWindow(amount);
            return;
        } 
        
        if (currentWalletAction === 'withdraw') {
            const upiId = walletUpiId.value.trim();
            const upiPattern = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

            if (!upiId) {
                walletError.textContent = 'Please enter your UPI ID';
                return;
            }
            if (!upiPattern.test(upiId)) {
                walletError.textContent = 'Please enter a valid UPI ID';
                return;
            }
            if (amount < MIN_WITHDRAWAL) {
                walletError.textContent = `Minimum Withdraw ${MIN_WITHDRAWAL}`;
                return;
            }
            if (!hasWithdrawUnlocked()) {
                showStatusPopup('Withdrawal Locked! Add ₹2000 to Continue');
                return;
            }
            if (amount > balance) {
                walletError.textContent = 'Insufficient balance';
                return;
            }
            balance -= amount;
            alert('Your funds will be securely credited to your account within 7 working days');
            recordUserHistory('withdraw', 'Withdrawal request submitted', `Amount: Rs ${amount.toFixed(2)} | UPI: ${upiId}`);
            updateBalance();
        }
        walletOverlay.classList.add('hidden');
        profileOverlay.classList.remove('hidden'); // Go back to profile
    });

    paymentCancelBtn.addEventListener('click', () => {
        paymentOverlay.classList.add('hidden');
        walletOverlay.classList.add('hidden');
        profileOverlay.classList.remove('hidden');
    });

    paymentProceedBtn.addEventListener('click', startAutomaticPayment);

    paymentVerifyBtn.addEventListener('click', verifySelectedPayment);
    
    // Start the continuous loop
    requestAnimationFrame(gameLoop);
}

function openWalletModal(action) {
    if (accountType === 'demo') {
        alert("Please switch to Real Account to manage funds.");
        return;
    }
    currentWalletAction = action;
    walletUpiId.value = '';
    walletAmount.value = '';
    walletAmount.min = '1';
    walletError.textContent = '';
    paymentLinks.classList.add('hidden');
    profileOverlay.classList.add('hidden');
    walletOverlay.classList.remove('hidden');
    
    if (action === 'deposit') {
        walletTitle.textContent = "Deposit Money";
        walletUpiId.classList.add('hidden');
        walletAmount.placeholder = "Enter Amount";
        walletConfirmBtn.textContent = "Continue";
        walletConfirmBtn.style.backgroundColor = "#4caf50";
        paymentLinks.innerHTML = `
            <p>Custom amount ke bajay fixed Razorpay packages available hain.</p>
        `;
        paymentLinks.classList.remove('hidden');
    } else {
        walletTitle.textContent = "Withdraw Money";
        walletUpiId.classList.remove('hidden');
        walletUpiId.placeholder = "Enter UPI ID";
        walletAmount.value = String(MIN_WITHDRAWAL);
        walletAmount.min = String(MIN_WITHDRAWAL);
        walletAmount.placeholder = `Minimum ${MIN_WITHDRAWAL}`;
        walletConfirmBtn.textContent = "Withdraw";
        walletConfirmBtn.style.backgroundColor = "#ff9800";
    }
}

function openPaymentWindow(amount = null) {
    walletOverlay.classList.add('hidden');
    profileOverlay.classList.add('hidden');
    paymentOverlay.classList.remove('hidden');
    pendingDepositAmount = amount;
    paymentReferenceInput.value = '';
    paymentReferenceInput.classList.add('hidden');
    paymentVerifyBtn.classList.add('hidden');
    paymentProceedBtn.disabled = false;
    paymentStatus.textContent = '';
    paymentStatus.className = 'payment-status';
    renderPaymentPackages(amount);
}

function renderPaymentPackages(amount) {
    paymentPackages.innerHTML = '';
    const preferredPackage = RAZORPAY_PACKAGES.find((pkg) => pkg.payAmount === amount) || RAZORPAY_PACKAGES[0];

    paymentStatus.textContent = '';
    paymentStatus.className = 'payment-status';
    RAZORPAY_PACKAGES.forEach((pkg) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `payment-package${pkg.id === preferredPackage.id ? ' active' : ''}`;
        button.dataset.packageId = pkg.id;
        button.innerHTML = `
            <span class="package-price">Rs ${pkg.payAmount}</span>
            <span class="package-bonus">+${pkg.bonus} Bonus</span>
            <strong>Deposit</strong>
        `;
        button.addEventListener('click', () => selectPaymentPackage(pkg.id));
        paymentPackages.appendChild(button);
    });

    if (amount === null || !RAZORPAY_PACKAGES.some((pkg) => pkg.payAmount === amount)) {
        paymentStatus.textContent = 'Deposit package select karke Pay Now dabayein.';
        paymentStatus.className = 'payment-status info';
    }

    selectPaymentPackage(preferredPackage.id);
}

function selectPaymentPackage(packageId) {
    selectedPaymentPackage = RAZORPAY_PACKAGES.find((pkg) => pkg.id === packageId) || null;

    document.querySelectorAll('.payment-package').forEach((button) => {
        button.classList.toggle('active', button.dataset.packageId === selectedPaymentPackage?.id);
    });

    if (!selectedPaymentPackage) {
        paymentAmountLabel.textContent = 'Rs 0';
        paymentMethodInfo.textContent = 'Package select karein.';
        return;
    }

    paymentAmountLabel.textContent = `Rs ${selectedPaymentPackage.payAmount} + Rs ${selectedPaymentPackage.bonus}`;
    paymentMethodInfo.textContent = `Pay Rs ${selectedPaymentPackage.payAmount} and wallet me automatic Rs ${selectedPaymentPackage.creditAmount} credit hoga.`;
}

async function verifySelectedPayment() {
    if (!selectedPaymentPackage) {
        paymentStatus.textContent = 'Package select karein.';
        paymentStatus.className = 'payment-status error';
        return;
    }

    const paymentReference = paymentReferenceInput.value.trim();
    if (!paymentReference) {
        paymentStatus.textContent = 'Payment ID / Reference enter karein.';
        paymentStatus.className = 'payment-status error';
        return;
    }

    paymentVerifyBtn.disabled = true;
    paymentStatus.textContent = 'Payment verify ho raha hai...';
    paymentStatus.className = 'payment-status info';

    try {
        const response = await fetch(PAYMENT_VERIFY_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                paymentId: paymentReference,
                packageId: selectedPaymentPackage.id,
                payAmount: selectedPaymentPackage.payAmount,
                creditAmount: selectedPaymentPackage.creditAmount,
                username: localStorage.getItem('aviator_username') || '',
                phone: localStorage.getItem('aviator_phone') || '',
                email: localStorage.getItem('aviator_email') || ''
            })
        });

        const result = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(result?.message || 'verify_failed');
        }

        if (!result.verified) {
            paymentStatus.textContent = result.message || 'Payment abhi verify nahi hua. Thodi der baad fir try karein.';
            paymentStatus.className = 'payment-status error';
            return;
        }

        realBalance = Number(result.realBalance) || 0;
        localStorage.setItem('aviator_balance', realBalance);
        totalVerifiedDeposit = Number(result.totalVerifiedDeposit) || 0;
        localStorage.setItem('aviator_total_verified_deposit', totalVerifiedDeposit);
        recordUserHistory(
            'deposit',
            'Payment verified',
            `Paid Rs ${selectedPaymentPackage.payAmount} and credited Rs ${selectedPaymentPackage.creditAmount}.`
        );

        if (accountType === 'real') {
            balance = realBalance;
            updateBalance();
        }

        pendingDepositAmount = 0;
        paymentStatus.textContent = accountType === 'real'
            ? `Verified. Rs ${selectedPaymentPackage.creditAmount} real wallet me add ho gaya.`
            : `Verified. Rs ${selectedPaymentPackage.creditAmount} real wallet me add ho gaya. Demo balance same rahega.`;
        paymentStatus.className = 'payment-status success';

        setTimeout(() => {
            paymentOverlay.classList.add('hidden');
            walletOverlay.classList.add('hidden');
            profileOverlay.classList.remove('hidden');
        }, 1200);
    } catch (error) {
        paymentStatus.textContent = error.message || 'Real verification ke liye backend/API chahiye.';
        paymentStatus.className = 'payment-status error';
    } finally {
        paymentVerifyBtn.disabled = false;
    }
}

async function completeAutomaticPayment(paymentResponse) {
    const response = await fetch(PAYMENT_COMPLETE_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            packageId: selectedPaymentPackage.id,
            username: localStorage.getItem('aviator_username') || '',
            phone: localStorage.getItem('aviator_phone') || '',
            email: localStorage.getItem('aviator_email') || '',
            razorpay_order_id: paymentResponse.razorpay_order_id,
            razorpay_payment_id: paymentResponse.razorpay_payment_id,
            razorpay_signature: paymentResponse.razorpay_signature
        })
    });

    const result = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(result?.message || 'Payment verification failed.');
    }

    if (!result.verified) {
        throw new Error(result?.message || 'Payment verify nahi ho saka.');
    }

    realBalance = Number(result.realBalance) || 0;
    localStorage.setItem('aviator_balance', realBalance);
    totalVerifiedDeposit = Number(result.totalVerifiedDeposit) || 0;
    localStorage.setItem('aviator_total_verified_deposit', totalVerifiedDeposit);
    recordUserHistory(
        'deposit',
        'Payment verified',
        `Paid Rs ${selectedPaymentPackage.payAmount} and credited Rs ${selectedPaymentPackage.creditAmount}.`
    );

    if (accountType === 'real') {
        balance = realBalance;
        updateBalance();
    }

    pendingDepositAmount = 0;
    paymentStatus.textContent = `Verified. Rs ${selectedPaymentPackage.creditAmount} real wallet me add ho gaya.`;
    paymentStatus.className = 'payment-status success';

    setTimeout(() => {
        paymentOverlay.classList.add('hidden');
        walletOverlay.classList.add('hidden');
        profileOverlay.classList.remove('hidden');
    }, 1200);
}

async function startAutomaticPayment() {
    if (!selectedPaymentPackage) {
        paymentStatus.textContent = 'Pehle ek package select karein.';
        paymentStatus.className = 'payment-status error';
        return;
    }

    if (!window.Razorpay) {
        paymentStatus.textContent = 'Razorpay checkout load nahi hua. Page refresh karke fir try karein.';
        paymentStatus.className = 'payment-status error';
        return;
    }

    paymentProceedBtn.disabled = true;
    paymentStatus.textContent = 'Secure checkout prepare ho raha hai...';
    paymentStatus.className = 'payment-status info';

    try {
        const configResponse = await fetch(PAYMENT_CONFIG_API);
        const configResult = await configResponse.json().catch(() => null);
        if (!configResponse.ok || !configResult?.ok || !configResult?.keyId) {
            throw new Error(configResult?.message || 'Payment config load nahi ho saka.');
        }

        const userProfile = getUserProfilePayload();
        const orderResponse = await fetch(PAYMENT_ORDER_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                packageId: selectedPaymentPackage.id,
                username: userProfile.username,
                phone: userProfile.phone,
                email: userProfile.email
            })
        });

        const orderResult = await orderResponse.json().catch(() => null);
        if (!orderResponse.ok || !orderResult?.ok) {
            throw new Error(orderResult?.message || 'Payment order create nahi ho saka.');
        }

        paymentStatus.textContent = 'Razorpay checkout open ho raha hai...';
        paymentStatus.className = 'payment-status info';

        const razorpay = new window.Razorpay({
            key: configResult.keyId,
            amount: orderResult.amount,
            currency: orderResult.currency,
            name: 'Game Wep',
            description: `Deposit Rs ${selectedPaymentPackage.payAmount}`,
            order_id: orderResult.orderId,
            prefill: {
                name: userProfile.username,
                contact: userProfile.phone,
                email: userProfile.email
            },
            notes: {
                packageId: selectedPaymentPackage.id,
                creditAmount: String(selectedPaymentPackage.creditAmount)
            },
            theme: {
                color: '#f4d26f'
            },
            modal: {
                ondismiss: () => {
                    paymentProceedBtn.disabled = false;
                    paymentStatus.textContent = 'Payment checkout close ho gaya. Aap dubara try kar sakte hain.';
                    paymentStatus.className = 'payment-status info';
                }
            },
            handler: async (paymentResponse) => {
                paymentStatus.textContent = 'Payment verify ho raha hai...';
                paymentStatus.className = 'payment-status info';

                try {
                    await completeAutomaticPayment(paymentResponse);
                } catch (error) {
                    paymentStatus.textContent = error.message || 'Automatic verification failed.';
                    paymentStatus.className = 'payment-status error';
                } finally {
                    paymentProceedBtn.disabled = false;
                }
            }
        });

        razorpay.on('payment.failed', (event) => {
            paymentProceedBtn.disabled = false;
            paymentStatus.textContent = event?.error?.description || 'Payment failed. Please try again.';
            paymentStatus.className = 'payment-status error';
        });

        razorpay.open();
    } catch (error) {
        paymentProceedBtn.disabled = false;
        paymentStatus.textContent = error.message || 'Automatic payment start nahi ho saka.';
        paymentStatus.className = 'payment-status error';
    }
}

function renderLiveBets() {
    liveBetsTableBody.innerHTML = '';
    const myUsername = localStorage.getItem('aviator_username');
    
    // Sort bets by amount, descending
    liveBets.sort((a, b) => b.amount - a.amount);

    liveBets.forEach(bet => {
        const row = document.createElement('tr');
        if (bet.name === myUsername) {
            row.classList.add('my-bet');
        }
        row.innerHTML = `
            <td>${bet.name}</td>
            <td>${bet.amount.toFixed(0)}</td>
            <td>${bet.cashedOut ? bet.cashoutMult.toFixed(2) + 'x' : '-'}</td>
            <td class="${bet.cashedOut ? 'win-col' : ''}">${bet.cashedOut ? '₹' + bet.profit.toFixed(0) : '-'}</td>
        `;
        liveBetsTableBody.appendChild(row);
    });
}

function generateRandomUsername() {
    const prefixes = ['Player', 'User', 'Agent', 'Rider', 'Ghost'];
    const randomNum = Math.floor(Math.random() * 9000) + 1000;
    return prefixes[Math.floor(Math.random() * prefixes.length)] + randomNum;
}

function generateReferralCode(username) {
    // Generates a code like "USER4821"
    const namePart = username.substring(0, 4).toUpperCase();
    const randomPart = Math.floor(1000 + Math.random() * 9000);
    return `${namePart}${randomPart}`;
}

function updateBalance() {
    if (accountType === 'demo' && balance < 200) {
        balance = 10000.00;
    }

    balanceDisplay.textContent = `₹${balance.toFixed(2)}`;
    if (accountType === 'real') {
        realBalance = balance;
        localStorage.setItem('aviator_balance', balance);
        balanceDisplay.style.color = '#4caf50'; // Green for Real
    } else {
        demoBalance = balance;
        localStorage.setItem('aviator_demo_balance', balance);
        balanceDisplay.style.color = '#2196f3'; // Blue for Demo
    }
}

function createAccountSwitcher() {
    const select = document.createElement('select');
    select.id = 'accountSelect';
    select.style.padding = '5px';
    select.style.marginRight = '10px';
    select.style.borderRadius = '4px';
    select.style.backgroundColor = '#333';
    select.style.color = '#fff';
    select.style.border = '1px solid #555';
    select.style.cursor = 'pointer';

    const optDemo = document.createElement('option');
    optDemo.value = 'demo';
    optDemo.textContent = 'Demo Account';
    
    const optReal = document.createElement('option');
    optReal.value = 'real';
    optReal.textContent = 'Real Account';
    
    select.appendChild(optDemo);
    select.appendChild(optReal);
    select.value = accountType;
    
    select.addEventListener('change', (e) => switchAccount(e.target.value));
    
    if (balanceDisplay && balanceDisplay.parentNode) {
        balanceDisplay.parentNode.insertBefore(select, balanceDisplay);
    }
}

function resetRoundStateForAccountSwitch() {
    stopRoundMusic();
    hasBet = false;
    isCashedOut = false;
    myBet = 0;
    nextRoundBet = 0;
    liveBets = [];
    isRoundSetup = false;
    isCrashed = false;
    crashPointForCurrentRound = 1.0;
    lastHistoryRoundId = 0;
    renderLiveBets();
    crashMessage.style.display = 'none';
}

function switchAccount(type) {
    if (hasBet || nextRoundBet > 0) {
        alert("Cannot switch account while a bet is active or queued!");
        document.getElementById('accountSelect').value = accountType;
        return;
    }

    resetRoundStateForAccountSwitch();
    accountType = type;
    balance = (accountType === 'real') ? realBalance : demoBalance;

    if (accountType === 'real') {
        currentRoundId++;
        currentRoundStartTime = Date.now();
        lastProcessedRoundId = currentRoundId - 1;
    } else {
        currentRoundStartTime = Date.now();
        currentRoundId++;
        lastProcessedRoundId = currentRoundId - 1;
    }

    updateBalance();
}

function addHistory(val) {
    const div = document.createElement('div');
    div.className = `history-item ${val >= 2.0 ? 'high' : 'low'}`;
    div.textContent = `${val}x`;
    historyBar.prepend(div);
    if (historyBar.children.length > 10) historyBar.lastChild.remove();
}

function getCrashPoint(roundId, userBet, consecutiveLosses) {
    if (accountType === 'demo') {
        // Use Math.random() for better distribution in demo mode
        const demoRandom = Math.random();
        
        // 95% Chance: 8x to 100x
        if (demoRandom < 0.95) {
            return 8.00 + (Math.random() * 92.00);
        } else {
            // 5% Chance: Around 2x (1.50x to 2.50x)
            return 1.50 + (Math.random() * 1.00);
        }
    }

    if (!realRoundCrashPoints[roundId]) {
        realRoundCrashPoints[roundId] = 1.00 + (Math.random() * 19.00);
    }

    return Math.min(Math.max(realRoundCrashPoints[roundId], 1.00), REAL_MAX_CRASH_POINT);
}

function getSharedRealRoundState(now) {
    if (!sharedGameState) {
        return null;
    }

    const serverNow = now + sharedServerOffset;
    const totalRoundDuration = Number(sharedGameState.totalRoundDuration || 1);
    const roundEpochMs = Number(sharedGameState.roundEpochMs || 0);
    const derivedRoundIndex = Math.floor(Math.max(0, serverNow - roundEpochMs) / totalRoundDuration);
    const derivedRoundId = derivedRoundIndex + 1;
    const roundStartTime = roundEpochMs + (derivedRoundIndex * totalRoundDuration);
    const timeIntoRound = serverNow - roundStartTime;

    let crashPoint = null;
    if (derivedRoundId === Number(sharedGameState.roundId)) {
        crashPoint = Number(sharedGameState.crashPoint);
    } else if (sharedGameState.nextRound && derivedRoundId === Number(sharedGameState.nextRound.roundId)) {
        crashPoint = Number(sharedGameState.nextRound.crashPoint);
    } else {
        syncSharedGameState();
        return null;
    }

    const waitDuration = Number(sharedGameState.waitDuration || WAIT_DURATION);
    const crashHoldDuration = Number(sharedGameState.crashHoldDuration || REAL_CRASH_HOLD_DURATION);
    const flightGrowthRate = Number(sharedGameState.flightGrowthRate || 0.15);
    const crashTime = waitDuration + Math.ceil((Math.log(crashPoint) / flightGrowthRate) * 1000);

    let phase = 'crashed';
    if (timeIntoRound < waitDuration) {
        phase = 'waiting';
    } else if (timeIntoRound < crashTime) {
        phase = 'flying';
    } else if (timeIntoRound < crashTime + crashHoldDuration) {
        phase = 'crashed';
    } else {
        syncSharedGameState();
        return null;
    }

    return { roundId: derivedRoundId, timeIntoRound, phase, crashPoint };
}

function gameLoop() {
    const now = Date.now();
    const realRoundState = getSharedRealRoundState(now);
    const roundId = realRoundState ? realRoundState.roundId : currentRoundId;
    const timeIntoRound = realRoundState ? realRoundState.timeIntoRound : (now - currentRoundStartTime);
    
    // Clear Canvas
    ctx.fillStyle = '#0f1923';
    ctx.fillRect(0, 0, width, height);

    // Draw Grid (Optional)
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height - 50);
    ctx.lineTo(width, height - 50); // X-axis
    ctx.stroke();

    // --- PHASE: WAITING ---
    if (timeIntoRound < WAIT_DURATION) {
        stopRoundMusic();
        const timeLeft = ((WAIT_DURATION - timeIntoRound) / 1000).toFixed(1);
        
        multiplierDisplay.textContent = `NEXT ROUND: ${timeLeft}s`;
        multiplierDisplay.style.fontSize = "2rem";
        multiplierDisplay.style.color = '#fff';
        crashMessage.style.display = 'none';
        
        // New Round Logic
        if (lastProcessedRoundId !== roundId) {
            isRoundSetup = false; // Reset setup flag for the new round
            isCrashed = false;
            hasBet = false;
            isCashedOut = false;
            myBet = 0;
            fakeLiveBets = [];
            
            if (nextRoundBet > 0) {
                myBet = nextRoundBet;
                balance -= myBet;
                updateBalance();
                hasBet = true;
                nextRoundBet = 0;
                syncLiveBetAction('place', { amount: myBet });
            }
            lastProcessedRoundId = roundId;
            refreshSharedLiveBets();
        }
        
        // Button State
        if (hasBet) {
             actionButton.textContent = `CANCEL (X) ₹${myBet}`;
             actionButton.className = "btn-cancel";
             actionButton.disabled = false;
        } else {
             actionButton.textContent = "BET";
             actionButton.className = "btn-bet";
             actionButton.disabled = false;
        }
    } 
    // --- PHASE: FLYING ---
    else {
        if (!isRoundMusicPlaying) {
            playRoundMusic();
        }

        // --- ONE-TIME SETUP FOR THE FLYING PHASE ---
        if (!isRoundSetup) {
            // 1. Simulate other players and populate live bets
            fakeLiveBets = []; // Clear previous round's fake bets
            const fakePlayerCount = Math.floor(Math.random() * 20) + 10; // 10-29 fake players
            for (let i = 0; i < fakePlayerCount; i++) {
                const fakeBetAmount = Math.floor(Math.random() * 150 + 5); // Fake bets between 5 and 155
                
                let target = 1 + (Math.random() * 3); 
                if (Math.random() > 0.8) target = 1 + (Math.random() * 10);

                fakeLiveBets.push({ 
                    name: generateRandomUsername(), 
                    amount: fakeBetAmount,
                    target: target,
                    cashedOut: false,
                    cashoutMult: 0,
                    profit: 0
                });
            }

            // Add our bet to the list if it was placed
            // Render final merged list for this round
            rebuildLiveBets();
            refreshSharedLiveBets();

            // 2. Determine the single, final crash point for this round
            // This now uses the final `myBet` value after the waiting period.
            crashPointForCurrentRound = realRoundState
                ? realRoundState.crashPoint
                : getCrashPoint(roundId, myBet, consecutiveLosses);

            isRoundSetup = true; // Mark setup as complete for this round
        }



        const flightTime = timeIntoRound - WAIT_DURATION;
        const flightSeconds = flightTime / 1000;
        
        // Multiplier Math
        let currentMultiplier = Math.pow(Math.E, 0.15 * flightSeconds);
        if (currentMultiplier < 1) currentMultiplier = 1;
        
        // Check if already crashed or needs to crash
        const shouldCrash = realRoundState
            ? realRoundState.phase === 'crashed'
            : (isCrashed || currentMultiplier >= crashPointForCurrentRound);

        if (shouldCrash) {
            stopRoundMusic();
            // CRASHED
            if (!isCrashed) {
                isCrashed = true;
                crashTimestamp = now;
                playCrashBlastSound();

                // This is the moment of the crash. Check if player lost.
                if (hasBet && !isCashedOut) {
                    consecutiveLosses++;
                    recordUserHistory(
                        'loss',
                        'Bet lost',
                        `Bet Rs ${myBet.toFixed(2)} lost at crash ${crashPointForCurrentRound.toFixed(2)}x.`
                    );
                }
                
                if (lastHistoryRoundId !== roundId) {
                    addHistory(crashPointForCurrentRound.toFixed(2));
                    lastHistoryRoundId = roundId;
                }
            }
            
            multiplierDisplay.textContent = `${crashPointForCurrentRound.toFixed(2)}x`;
            multiplierDisplay.style.color = '#e91e63';
            crashMessage.textContent = `CRASHED @ ${crashPointForCurrentRound.toFixed(2)}x`;
            crashMessage.style.display = 'block';
            
            actionButton.textContent = "WAIT FOR NEXT ROUND";
            actionButton.className = "btn-waiting";
            actionButton.disabled = true;

            // Restart Round after 3 seconds
            if (!realRoundState && now - crashTimestamp > 3000) {
                currentRoundId++;
                currentRoundStartTime = now;
                isCrashed = false;
                isRoundSetup = false;
            }
            
        } else {
            // FLYING
            multiplierDisplay.textContent = `${currentMultiplier.toFixed(2)}x`;
            multiplierDisplay.style.fontSize = "4rem";
            multiplierDisplay.style.color = '#fff';
            
            // Simulate Bot Cashouts
            let needsRender = false;
            fakeLiveBets.forEach(bet => {
                if (!bet.cashedOut && bet.target !== null) { // Check if it's a bot (has target)
                    if (currentMultiplier >= bet.target) {
                        bet.cashedOut = true;
                        bet.cashoutMult = bet.target;
                        bet.profit = bet.amount * bet.target;
                        needsRender = true;
                    }
                }
            });
            if (needsRender) rebuildLiveBets();

            drawPlane(currentMultiplier, flightSeconds);
            
            // Button State
            if (hasBet && !isCashedOut) {
                const winAmount = (myBet * currentMultiplier).toFixed(2);
                actionButton.textContent = `CASHOUT ₹${winAmount}`;
                actionButton.className = "btn-cashout";
                actionButton.disabled = false;
            } else if (isCashedOut) {
                 actionButton.textContent = "CASHED OUT";
                 actionButton.className = "btn-waiting";
                 actionButton.disabled = true;
            } else {
                 if (nextRoundBet > 0) {
                     actionButton.textContent = `CANCEL NEXT (X) ₹${nextRoundBet}`;
                     actionButton.className = "btn-cancel";
                 } else {
                     actionButton.textContent = "PLACE BET FOR NEXT";
                     actionButton.className = "btn-bet";
                 }
                 actionButton.disabled = false;
            }
        }
    }
    
    requestAnimationFrame(gameLoop);
}

function drawPlane(multiplier, time) {
    const maxTime = 20; 
    const progress = time / maxTime;
    
    const x = Math.min(width * progress, width - 50);
    const y = height - 50 - (Math.min((multiplier - 1) * 100, height - 100));

    ctx.strokeStyle = '#e91e63';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, height - 50);
    ctx.quadraticCurveTo(x / 2, height - 50, x, y);
    ctx.stroke();
    
    ctx.shadowBlur = 20;
    ctx.shadowColor = "#e91e63";

    if (isChartMarkerReady) {
        ctx.drawImage(
            chartMarkerImage,
            x - CHART_MARKER_SIZE / 2,
            y - CHART_MARKER_SIZE / 2,
            CHART_MARKER_SIZE,
            CHART_MARKER_SIZE
        );
    } else {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.shadowBlur = 0;
}

function handleActionButtonClick() {
    const now = Date.now();
    const realRoundState = getSharedRealRoundState(now);
    const timeIntoRound = realRoundState ? realRoundState.timeIntoRound : (now - currentRoundStartTime);
    
    const betAmount = parseFloat(betInput.value);
    if (isNaN(betAmount) || betAmount < MIN_BET) {
        alert(`Minimum bet is ₹${MIN_BET}`);
        return;
    }

    // If Waiting Phase
    if (timeIntoRound < WAIT_DURATION) {
        if (!hasBet) {
            if (balance < betAmount) { alert("Insufficient balance"); return; }
            myBet = betAmount;
            balance -= myBet;
            updateBalance();
            hasBet = true;
            recordUserHistory('bet', 'Bet placed', `Placed bet of Rs ${myBet.toFixed(2)}.`);
            syncLiveBetAction('place', { amount: myBet });

        } else {
            // CANCEL BET
            balance += myBet;
            updateBalance();
            recordUserHistory('bet', 'Bet cancelled', `Cancelled bet of Rs ${myBet.toFixed(2)} before round start.`);
            hasBet = false;
            myBet = 0;
            
            syncLiveBetAction('cancel');
        }
    } 
    // If Flying Phase
    else {
        // If I am playing, I want to cashout
        if (hasBet && !isCashedOut) {
             const flightSeconds = (timeIntoRound - WAIT_DURATION) / 1000;
             let currentMultiplier = Math.pow(Math.E, 0.15 * flightSeconds);
             
             const activeCrashPoint = realRoundState ? realRoundState.crashPoint : crashPointForCurrentRound;

             if (currentMultiplier < activeCrashPoint) {
                 // Success Cashout
                 isCashedOut = true;
                 const winAmount = myBet * currentMultiplier;
                 consecutiveLosses = 0; // Reset loss counter on a win
                 balance += winAmount;
                 updateBalance();
                 recordUserHistory(
                     'win',
                     'Cashout successful',
                     `Bet Rs ${myBet.toFixed(2)} cashed out at ${currentMultiplier.toFixed(2)}x for Rs ${winAmount.toFixed(2)}.`
                 );

                 // Update my bet in list
                 syncLiveBetAction('cashout', {
                     cashoutMult: currentMultiplier,
                     profit: winAmount
                 });
             }
        } else {
            // I am not playing, I want to bet for NEXT round
            if (nextRoundBet === 0) {
                 if (balance < betAmount) { alert("Insufficient balance"); return; }
                 nextRoundBet = betAmount;
                 recordUserHistory('bet', 'Next round bet queued', `Queued bet of Rs ${nextRoundBet.toFixed(2)} for the next round.`);
                 // Deduct later or lock now? For simplicity, we just set the flag.
                 // The loop will handle deduction at round start.
            } else {
                // CANCEL NEXT BET
                recordUserHistory('bet', 'Next round bet cancelled', `Cancelled queued bet of Rs ${nextRoundBet.toFixed(2)}.`);
                nextRoundBet = 0;
            }
        }
    }
}


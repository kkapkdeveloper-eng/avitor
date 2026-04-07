require('dotenv').config();

const express = require('express');
const crypto = require('crypto');
const path = require('path');
const Razorpay = require('razorpay');
const { createClient } = require('@supabase/supabase-js');
const {
    supabaseAdmin,
    isInternalAuthEmail,
    getUserByIdentifier,
    getUserByUsername,
    getPaymentByPaymentId,
    syncUser,
    verifyAndCreditPayment
} = require('./db');

const app = express();
const port = Number(process.env.PORT) || 3000;
const WAIT_DURATION = 4000;
const REAL_CRASH_HOLD_DURATION = 3000;
const REAL_MAX_CRASH_POINT = 20.0;
const FLIGHT_GROWTH_RATE = 0.15;
const MAX_FLIGHT_DURATION = Math.ceil((Math.log(REAL_MAX_CRASH_POINT) / FLIGHT_GROWTH_RATE) * 1000);
const TOTAL_ROUND_DURATION = WAIT_DURATION + MAX_FLIGHT_DURATION + REAL_CRASH_HOLD_DURATION;
const ROUND_EPOCH_MS = Number(process.env.GAME_ROUND_EPOCH_MS) || Date.UTC(2026, 0, 1, 0, 0, 0);
const GAME_ROUND_SEED = process.env.GAME_ROUND_SEED || 'game-wep-shared-chart-seed';
const sharedLiveBets = new Map();

const packageConfig = {
    pkg_100: { payAmount: 100, creditAmount: 110 },
    pkg_150: { payAmount: 150, creditAmount: 200 },
    pkg_200: { payAmount: 200, creditAmount: 300 },
    pkg_500: { payAmount: 500, creditAmount: 750 },
    pkg_1000: { payAmount: 1000, creditAmount: 1500 },
    pkg_2000: { payAmount: 2000, creditAmount: 3000 },
    pkg_5000: { payAmount: 5000, creditAmount: 7500 }
};

let razorpay = null;
let publicSupabase = null;
if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    razorpay = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
    });
}

if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
    publicSupabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    });
}

function buildInternalAuthEmail(username, phone) {
    const safeUsername = String(username || 'user').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    const safePhone = String(phone || '').trim().replace(/\D+/g, '');
    const uniquePart = safePhone || safeUsername || `user${Date.now()}`;
    return `${uniquePart}@gamewep.local`;
}

function sanitizeUserForClient(user) {
    if (!user) return user;

    return {
        ...user,
        email: isInternalAuthEmail(user.email) ? '' : user.email
    };
}

app.use(express.json({
    verify: (req, res, buf) => {
        if (req.originalUrl === '/api/payments/webhook') {
            req.rawBody = buf.toString('utf8');
        }
    }
}));
app.use(express.static(__dirname));

async function creditVerifiedPackagePayment({
    paymentId,
    packageId,
    username,
    phone = '',
    email = '',
    payment
}) {
    const selectedPackage = packageConfig[packageId];
    if (!selectedPackage) {
        const error = new Error('INVALID_PACKAGE');
        error.code = 'INVALID_PACKAGE';
        throw error;
    }

    if (payment.amount !== selectedPackage.payAmount * 100) {
        const error = new Error('AMOUNT_MISMATCH');
        error.code = 'AMOUNT_MISMATCH';
        throw error;
    }

    if (payment.status !== 'captured' && payment.status !== 'authorized') {
        const error = new Error('PAYMENT_NOT_SUCCESS');
        error.code = 'PAYMENT_NOT_SUCCESS';
        throw error;
    }

    return verifyAndCreditPayment({
        paymentId,
        packageId,
        username,
        phone,
        email,
        payAmount: selectedPackage.payAmount,
        creditAmount: selectedPackage.creditAmount,
        razorpayStatus: payment.status
    });
}

function getDeterministicCrashPoint(roundId) {
    const digest = crypto
        .createHmac('sha256', GAME_ROUND_SEED)
        .update(String(roundId))
        .digest();
    const randomValue = digest.readUInt32BE(0) / 0xffffffff;
    return Math.min(Math.max(1 + (randomValue * (REAL_MAX_CRASH_POINT - 1)), 1), REAL_MAX_CRASH_POINT);
}

function buildSharedRoundState(now = Date.now()) {
    const elapsed = Math.max(0, now - ROUND_EPOCH_MS);
    const roundIndex = Math.floor(elapsed / TOTAL_ROUND_DURATION);
    const roundId = roundIndex + 1;
    const roundStartTime = ROUND_EPOCH_MS + (roundIndex * TOTAL_ROUND_DURATION);
    const timeIntoRound = now - roundStartTime;
    const crashPoint = getDeterministicCrashPoint(roundId);
    const crashTime = WAIT_DURATION + Math.ceil((Math.log(crashPoint) / FLIGHT_GROWTH_RATE) * 1000);

    let phase = 'crashed';
    if (timeIntoRound < WAIT_DURATION) {
        phase = 'waiting';
    } else if (timeIntoRound < crashTime) {
        phase = 'flying';
    }

    return {
        serverNow: now,
        roundId,
        roundStartTime,
        timeIntoRound,
        crashPoint,
        crashTime,
        phase,
        waitDuration: WAIT_DURATION,
        crashHoldDuration: REAL_CRASH_HOLD_DURATION,
        totalRoundDuration: TOTAL_ROUND_DURATION,
        flightGrowthRate: FLIGHT_GROWTH_RATE,
        roundEpochMs: ROUND_EPOCH_MS,
        nextRound: {
            roundId: roundId + 1,
            crashPoint: getDeterministicCrashPoint(roundId + 1)
        }
    };
}

function cleanupSharedLiveBets(activeRoundId) {
    for (const roundId of sharedLiveBets.keys()) {
        if (roundId < activeRoundId - 1) {
            sharedLiveBets.delete(roundId);
        }
    }
}

function getRoundLiveBets(roundId) {
    const roundStore = sharedLiveBets.get(roundId);
    if (!roundStore) {
        return [];
    }

    return Array.from(roundStore.values()).sort((a, b) => b.amount - a.amount);
}

app.get('/api/game/state', (req, res) => {
    const state = buildSharedRoundState();
    cleanupSharedLiveBets(state.roundId);

    return res.json({
        ok: true,
        state
    });
});

app.get('/api/game/live-bets', (req, res) => {
    const state = buildSharedRoundState();
    cleanupSharedLiveBets(state.roundId);

    return res.json({
        ok: true,
        roundId: state.roundId,
        bets: getRoundLiveBets(state.roundId)
    });
});

app.get('/api/payments/config', (req, res) => {
    return res.json({
        ok: true,
        keyId: process.env.RAZORPAY_KEY_ID || ''
    });
});

app.post('/api/payments/order', async (req, res) => {
    const { packageId, username = '', phone = '', email = '' } = req.body || {};
    const selectedPackage = packageConfig[packageId];

    if (!selectedPackage) {
        return res.status(400).json({
            ok: false,
            message: 'Invalid package select hua hai.'
        });
    }

    if (!String(username).trim()) {
        return res.status(400).json({
            ok: false,
            message: 'Username required hai.'
        });
    }

    if (!razorpay) {
        return res.status(500).json({
            ok: false,
            message: 'Razorpay keys missing hain. Server .env check karein.'
        });
    }

    try {
        await syncUser({ username, phone, email });

        const receipt = `gw_${packageId}_${Date.now()}`.slice(0, 40);
        const order = await razorpay.orders.create({
            amount: selectedPackage.payAmount * 100,
            currency: 'INR',
            receipt,
            notes: {
                packageId,
                username: String(username).trim(),
                phone: String(phone || '').trim(),
                email: String(email || '').trim().toLowerCase(),
                creditAmount: String(selectedPackage.creditAmount)
            }
        });

        return res.json({
            ok: true,
            keyId: process.env.RAZORPAY_KEY_ID,
            orderId: order.id,
            amount: order.amount,
            currency: order.currency,
            packageId,
            payAmount: selectedPackage.payAmount,
            creditAmount: selectedPackage.creditAmount
        });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            message: 'Payment order create nahi ho saka.'
        });
    }
});

app.post('/api/game/live-bets', (req, res) => {
    const { action = '', username = '', amount = 0, cashoutMult = 0, profit = 0 } = req.body || {};
    const normalizedUsername = String(username).trim();

    if (!normalizedUsername) {
        return res.status(400).json({
            ok: false,
            message: 'Username required hai.'
        });
    }

    const state = buildSharedRoundState();
    cleanupSharedLiveBets(state.roundId);

    if (!sharedLiveBets.has(state.roundId)) {
        sharedLiveBets.set(state.roundId, new Map());
    }

    const roundStore = sharedLiveBets.get(state.roundId);
    const betKey = normalizedUsername.toLowerCase();

    if (action === 'place') {
        roundStore.set(betKey, {
            name: normalizedUsername,
            amount: Number(amount) || 0,
            target: null,
            cashedOut: false,
            cashoutMult: 0,
            profit: 0,
            isRealUser: true
        });
    } else if (action === 'cancel') {
        roundStore.delete(betKey);
    } else if (action === 'cashout') {
        const existingBet = roundStore.get(betKey);
        if (existingBet) {
            existingBet.cashedOut = true;
            existingBet.cashoutMult = Number(cashoutMult) || 0;
            existingBet.profit = Number(profit) || 0;
            roundStore.set(betKey, existingBet);
        }
    } else {
        return res.status(400).json({
            ok: false,
            message: 'Invalid live bet action.'
        });
    }

    return res.json({
        ok: true,
        roundId: state.roundId,
        phase: state.phase,
        bets: getRoundLiveBets(state.roundId)
    });
});

app.post('/api/auth/signup', async (req, res) => {
    const {
        username = '',
        phone = '',
        email = '',
        password = ''
    } = req.body || {};

    const normalizedUsername = String(username).trim();
    const normalizedPhone = String(phone).trim();
    const normalizedEmail = String(email).trim().toLowerCase();
    const resolvedEmail = normalizedEmail && normalizedEmail.includes('@')
        ? normalizedEmail
        : buildInternalAuthEmail(normalizedUsername, normalizedPhone);

    if (!publicSupabase) {
        return res.status(500).json({ ok: false, message: 'Supabase auth config missing hai.' });
    }

    if (normalizedUsername.length < 3) {
        return res.status(400).json({ ok: false, message: 'Name me kam se kam 3 characters chahiye.' });
    }

    if (normalizedPhone.length < 10) {
        return res.status(400).json({ ok: false, message: 'Valid phone number dalo.' });
    }

    if (String(password).length < 6) {
        return res.status(400).json({ ok: false, message: 'Password kam se kam 6 characters ka hona chahiye.' });
    }

    try {
        const existingUser = await getUserByIdentifier(normalizedPhone) || await getUserByIdentifier(normalizedUsername);
        if (existingUser) {
            return res.status(400).json({ ok: false, message: 'Username ya phone number pehle se use ho raha hai.' });
        }

        const { data, error } = await supabaseAdmin.auth.admin.createUser({
            email: resolvedEmail,
            password,
            email_confirm: true,
            user_metadata: {
                username: normalizedUsername,
                phone: normalizedPhone
            }
        });

        if (error) {
            return res.status(400).json({ ok: false, message: error.message });
        }

        const user = await syncUser({
            username: normalizedUsername,
            phone: normalizedPhone,
            email: resolvedEmail
        });

        return res.json({
            ok: true,
            mode: 'signup',
            user: sanitizeUserForClient(user),
            authUserId: data.user?.id || null
        });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            message: error?.message || 'Signup complete nahi ho saka.'
        });
    }
});

app.post('/api/auth/login', async (req, res) => {
    const { email = '', password = '' } = req.body || {};
    const normalizedIdentifier = String(email).trim().toLowerCase();

    if (!publicSupabase) {
        return res.status(500).json({ ok: false, message: 'Supabase auth config missing hai.' });
    }

    if (!normalizedIdentifier || !password) {
        return res.status(400).json({ ok: false, message: 'Username/phone aur password required hain.' });
    }

    try {
        const resolvedUser = await getUserByIdentifier(normalizedIdentifier);
        const resolvedEmail = normalizedIdentifier.includes('@')
            ? normalizedIdentifier
            : String(resolvedUser?.email || '').trim().toLowerCase();

        if (!resolvedEmail) {
            return res.status(401).json({ ok: false, message: 'Login failed.' });
        }

        const { data, error } = await publicSupabase.auth.signInWithPassword({
            email: resolvedEmail,
            password
        });

        if (error || !data.user) {
            return res.status(401).json({ ok: false, message: error?.message || 'Login failed.' });
        }

        const authUser = data.user;
        const username = String(authUser.user_metadata?.username || resolvedEmail.split('@')[0] || 'user').trim();
        const phone = String(authUser.user_metadata?.phone || '').trim();

        const user = await syncUser({
            username,
            phone,
            email: resolvedEmail
        });

        return res.json({
            ok: true,
            mode: 'login',
            user: sanitizeUserForClient(user),
            authUserId: authUser.id
        });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            message: error?.message || 'Login complete nahi ho saka.'
        });
    }
});

app.post('/api/auth/logout', (req, res) => {
    return res.json({ ok: true });
});

app.post('/api/users/sync', async (req, res) => {
    const { username = '', phone = '', email = '' } = req.body || {};

    if (!String(username).trim()) {
        return res.status(400).json({
            ok: false,
            message: 'Username required hai.'
        });
    }

    try {
        return res.json({
            ok: true,
            user: await syncUser({ username, phone, email })
        });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            message: 'User sync nahi ho saka.'
        });
    }
});

app.post('/api/payments/verify', async (req, res) => {
    const { paymentId, packageId, username, phone = '', email = '' } = req.body || {};
    const selectedPackage = packageConfig[packageId];

    if (!paymentId || !packageId || !username) {
        return res.status(400).json({
            verified: false,
            message: 'paymentId, packageId aur username required hain.'
        });
    }

    if (!selectedPackage) {
        return res.status(400).json({
            verified: false,
            message: 'Invalid package select hua hai.'
        });
    }

    if (!razorpay) {
        return res.status(500).json({
            verified: false,
            message: 'Razorpay keys missing hain. Server .env check karein.'
        });
    }

    try {
        if (await getPaymentByPaymentId(paymentId)) {
            return res.status(409).json({
                verified: false,
                message: 'Ye payment ID pehle hi use ho chuki hai.'
            });
        }

        const payment = await razorpay.payments.fetch(paymentId);

        if (!payment) {
            return res.status(404).json({
                verified: false,
                message: 'Payment record nahi mila.'
            });
        }

        if (payment.status !== 'captured' && payment.status !== 'authorized') {
            return res.json({
                verified: false,
                message: 'Payment abhi complete nahi hua.'
            });
        }

        const user = await creditVerifiedPackagePayment({
            paymentId,
            packageId,
            username,
            phone,
            email,
            payment
        });

        return res.json({
            verified: true,
            message: `Payment verified for ${username}.`,
            creditAmount: selectedPackage.creditAmount,
            payAmount: selectedPackage.payAmount,
            realBalance: user.realBalance,
            totalVerifiedDeposit: user.totalVerifiedDeposit
        });
    } catch (error) {
        if (error.code === 'DUPLICATE_PAYMENT') {
            return res.status(409).json({
                verified: false,
                message: 'Ye payment ID pehle hi use ho chuki hai.'
            });
        }

        const providerMessage = error && error.error && error.error.description
            ? error.error.description
            : 'Payment verify nahi ho saka.';

        return res.status(500).json({
            verified: false,
            message: providerMessage
        });
    }
});

app.post('/api/payments/complete', async (req, res) => {
    const {
        packageId,
        username = '',
        phone = '',
        email = '',
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signature
    } = req.body || {};
    const selectedPackage = packageConfig[packageId];

    if (!selectedPackage) {
        return res.status(400).json({
            verified: false,
            message: 'Invalid package select hua hai.'
        });
    }

    if (!paymentId || !orderId || !signature || !String(username).trim()) {
        return res.status(400).json({
            verified: false,
            message: 'Payment completion payload incomplete hai.'
        });
    }

    if (!razorpay) {
        return res.status(500).json({
            verified: false,
            message: 'Razorpay keys missing hain. Server .env check karein.'
        });
    }

    try {
        const expectedSignature = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(`${orderId}|${paymentId}`)
            .digest('hex');

        if (expectedSignature !== signature) {
            return res.status(400).json({
                verified: false,
                message: 'Invalid payment signature.'
            });
        }

        const existingPayment = await getPaymentByPaymentId(paymentId);
        if (existingPayment) {
            const user = await syncUser({ username, phone, email });
            return res.json({
                verified: true,
                message: 'Payment pehle hi credit ho chuki thi.',
                creditAmount: selectedPackage.creditAmount,
                payAmount: selectedPackage.payAmount,
                realBalance: user.realBalance,
                totalVerifiedDeposit: user.totalVerifiedDeposit
            });
        }

        const payment = await razorpay.payments.fetch(paymentId);

        if (!payment) {
            return res.status(404).json({
                verified: false,
                message: 'Payment record nahi mila.'
            });
        }

        if (payment.order_id !== orderId) {
            return res.status(400).json({
                verified: false,
                message: 'Order aur payment mismatch hai.'
            });
        }

        const user = await creditVerifiedPackagePayment({
            paymentId,
            packageId,
            username,
            phone,
            email,
            payment
        });

        return res.json({
            verified: true,
            message: 'Payment auto verified and wallet credited.',
            creditAmount: selectedPackage.creditAmount,
            payAmount: selectedPackage.payAmount,
            realBalance: user.realBalance,
            totalVerifiedDeposit: user.totalVerifiedDeposit
        });
    } catch (error) {
        if (error.code === 'DUPLICATE_PAYMENT') {
            const user = await syncUser({ username, phone, email });
            return res.json({
                verified: true,
                message: 'Payment pehle hi credit ho chuki thi.',
                creditAmount: selectedPackage.creditAmount,
                payAmount: selectedPackage.payAmount,
                realBalance: user.realBalance,
                totalVerifiedDeposit: user.totalVerifiedDeposit
            });
        }

        return res.status(500).json({
            verified: false,
            message: 'Automatic payment verification failed.'
        });
    }
});

app.post('/api/payments/webhook', async (req, res) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
        return res.status(500).json({ ok: false, message: 'Webhook secret missing.' });
    }

    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || '';
    const expectedSignature = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawBody)
        .digest('hex');

    if (!signature || signature !== expectedSignature) {
        return res.status(400).json({ ok: false, message: 'Invalid webhook signature.' });
    }

    const event = req.body || {};
    if (event.event !== 'payment.captured') {
        return res.json({ ok: true, ignored: true });
    }

    try {
        const paymentEntity = event.payload?.payment?.entity;
        const paymentId = paymentEntity?.id;
        const orderId = paymentEntity?.order_id;

        if (!paymentId || !orderId) {
            return res.status(400).json({ ok: false, message: 'Incomplete webhook payload.' });
        }

        if (await getPaymentByPaymentId(paymentId)) {
            return res.json({ ok: true, duplicate: true });
        }

        const payment = await razorpay.payments.fetch(paymentId);
        const order = await razorpay.orders.fetch(orderId);
        const orderNotes = order?.notes || {};
        const packageId = orderNotes.packageId;
        const username = orderNotes.username || '';
        const phone = orderNotes.phone || '';
        const email = orderNotes.email || '';

        await creditVerifiedPackagePayment({
            paymentId,
            packageId,
            username,
            phone,
            email,
            payment
        });

        return res.json({ ok: true, credited: true });
    } catch (error) {
        if (error.code === 'DUPLICATE_PAYMENT') {
            return res.json({ ok: true, duplicate: true });
        }

        return res.status(500).json({ ok: false, message: 'Webhook processing failed.' });
    }
});

app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
    console.log('Supabase database connection configured.');
});

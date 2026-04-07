const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Supabase env vars missing. SUPABASE_URL aur SUPABASE_SERVICE_ROLE_KEY required hain.');
}

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

function normalizeUserPayload(payload = {}) {
    return {
        username: String(payload.username || '').trim(),
        phone: String(payload.phone || '').trim(),
        email: String(payload.email || '').trim().toLowerCase()
    };
}

function mapUserRow(row) {
    if (!row) return null;

    return {
        id: row.id,
        username: row.username,
        phone: row.phone || '',
        email: row.email || '',
        realBalance: Number(row.real_balance) || 0,
        totalVerifiedDeposit: Number(row.total_verified_deposit) || 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

function isInternalAuthEmail(email = '') {
    return String(email).trim().toLowerCase().endsWith('@gamewep.local');
}

async function getUserByUsername(username) {
    const { data, error } = await supabase
        .from('users')
        .select('id, username, phone, email, real_balance, total_verified_deposit, created_at, updated_at')
        .eq('username', username)
        .maybeSingle();

    if (error) {
        throw error;
    }

    return mapUserRow(data);
}

async function getUserByIdentifier(identifier) {
    const normalizedIdentifier = String(identifier || '').trim().toLowerCase();
    if (!normalizedIdentifier) {
        return null;
    }

    let query = supabase
        .from('users')
        .select('id, username, phone, email, real_balance, total_verified_deposit, created_at, updated_at');

    if (normalizedIdentifier.includes('@')) {
        query = query.eq('email', normalizedIdentifier);
    } else {
        query = query.or(`username.eq.${normalizedIdentifier},phone.eq.${normalizedIdentifier}`);
    }

    const { data, error } = await query.maybeSingle();
    if (error) {
        throw error;
    }

    return mapUserRow(data);
}

async function syncUser(payload = {}) {
    const user = normalizeUserPayload(payload);
    if (!user.username) {
        throw new Error('Username required');
    }

    const now = new Date().toISOString();
    const existingUser = await getUserByUsername(user.username);

    if (!existingUser) {
        const { error } = await supabase
            .from('users')
            .insert({
                username: user.username,
                phone: user.phone,
                email: user.email,
                real_balance: 0,
                total_verified_deposit: 0,
                created_at: now,
                updated_at: now
            });

        if (error) {
            throw error;
        }
    } else {
        const { error } = await supabase
            .from('users')
            .update({
                phone: user.phone || existingUser.phone || '',
                email: user.email || existingUser.email || '',
                updated_at: now
            })
            .eq('id', existingUser.id);

        if (error) {
            throw error;
        }
    }

    return getUserByUsername(user.username);
}

async function getPaymentByPaymentId(paymentId) {
    const { data, error } = await supabase
        .from('payments')
        .select('id, payment_id')
        .eq('payment_id', paymentId)
        .maybeSingle();

    if (error) {
        throw error;
    }

    return data ? { id: data.id, paymentId: data.payment_id } : null;
}

async function verifyAndCreditPayment(params) {
    const existingPayment = await getPaymentByPaymentId(params.paymentId);
    if (existingPayment) {
        const error = new Error('DUPLICATE_PAYMENT');
        error.code = 'DUPLICATE_PAYMENT';
        throw error;
    }

    const user = await syncUser({
        username: params.username,
        phone: params.phone,
        email: params.email
    });

    const nextRealBalance = user.realBalance + Number(params.creditAmount || 0);
    const nextTotalVerifiedDeposit = user.totalVerifiedDeposit + Number(params.payAmount || 0);
    const now = new Date().toISOString();

    const { error: updateUserError } = await supabase
        .from('users')
        .update({
            real_balance: nextRealBalance,
            total_verified_deposit: nextTotalVerifiedDeposit,
            updated_at: now
        })
        .eq('id', user.id);

    if (updateUserError) {
        throw updateUserError;
    }

    const { error: insertPaymentError } = await supabase
        .from('payments')
        .insert({
            payment_id: params.paymentId,
            user_id: user.id,
            package_id: params.packageId,
            pay_amount: params.payAmount,
            credit_amount: params.creditAmount,
            razorpay_status: params.razorpayStatus,
            verified_at: now,
            created_at: now
        });

    if (insertPaymentError) {
        if (insertPaymentError.code === '23505') {
            const error = new Error('DUPLICATE_PAYMENT');
            error.code = 'DUPLICATE_PAYMENT';
            throw error;
        }

        throw insertPaymentError;
    }

    return getUserByUsername(user.username);
}

module.exports = {
    supabaseAdmin: supabase,
    isInternalAuthEmail,
    getUserByIdentifier,
    getUserByUsername,
    getPaymentByPaymentId,
    syncUser,
    verifyAndCreditPayment
};

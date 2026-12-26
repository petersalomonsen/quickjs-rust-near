import { KeyPair, Worker } from 'near-workspaces';
import { before, after, test, describe } from 'node:test';
import { expect } from 'chai';

describe('run simple js', { only: true }, () => {
    /**
     * @type {Worker}
     */
    let worker;

    /**
     * @type {Account}
     */
    let root;

    /**
     * @type {Contract}
     */
    let contract;

    /**
     * @type {KeyPair}
     */
    let contractAccountKeyPair;

    before(async () => {
        worker = await Worker.init();
        root = worker.rootAccount;
        contract = await root.devDeploy('out/main.wasm');
        contractAccountKeyPair = await contract.getKey();
    });
    after(async () => {
        await worker.tearDown();
    });
    test('should run custom javascript in contract', async () => {
        const result = await contract.callRaw(contract.accountId, 'run_script', {
            script: `print('hello');(function() { return 1234; })();`
        });
        expect(result.receipts_outcomes[0].outcome.logs[0]).to.equal('hello');
        expect(Buffer.from(result.status.SuccessValue, 'base64').toString()).to.equal('"1234"');
    });

    test('should submit javascript and call ', async () => {
        await contract.call(
            contract.accountId, 'submit_script',
            {
                script: `print('world');(function() { return 5678; })();`
            }
        );
        const result = await contract.callRaw(
            contract.accountId,
            'run_script_for_account',
            { account_id: contract.accountId }, {
            gas: "300000000000000"
        }
        );

        expect(Buffer.from(result.status.SuccessValue, 'base64').toString()).to.equal('"5678"');
        expect(result.receipts_outcomes[0].outcome.logs[0]).to.equal('world');
    }, 40000);

    test('should reject javascript that does not compile and keep the stored script', async () => {
        await contract.call(
            contract.accountId, 'submit_script',
            { script: `(function() { return 4321; })();` }
        );

        const submitResult = await contract.callRaw(
            contract.accountId, 'submit_script',
            { script: `function ( { syntax error` }
        );
        expect(submitResult.failed).to.equal(true);
        expect(JSON.stringify(submitResult.Failure)).to.contain('Failed to compile JavaScript');

        const runResult = await contract.callRaw(
            contract.accountId,
            'run_script_for_account',
            { account_id: contract.accountId },
            { gas: "300000000000000" }
        );
        expect(Buffer.from(runResult.status.SuccessValue, 'base64').toString()).to.equal('"4321"');
    }, 40000);

    test('should call a pure function that decides a policy', async () => {
        await contract.call(
            contract.accountId, 'submit_pure_function',
            {
                function_name: 'policy',
                script: `
function policy(proposal) {
    if (proposal.kind === 'change_policy') {
        return { approvals: ['key', 'identity'], delay_days: 30 };
    }
    if (proposal.kind === 'transfer' && proposal.amount_near <= 100) {
        return { approvals: ['key', 'identity'], delay_days: 0 };
    }
    if (proposal.signed_by.length === 1) {
        return { approvals: proposal.signed_by, delay_days: 180, veto_by: ['key', 'identity'] };
    }
    return { approvals: ['key', 'identity'], delay_days: 7 };
}`
            }
        );

        const callPolicy = async (proposal) => {
            const result = await contract.callRaw(
                contract.accountId,
                'call_pure_function_for_account',
                { account_id: contract.accountId, input: JSON.stringify(proposal) },
                { gas: "300000000000000" }
            );
            const gasBurnt = result.receipts_outcomes[0].outcome.gas_burnt;
            console.log(`policy evaluation burnt ${(gasBurnt / 1e12).toFixed(2)} Tgas`);
            return JSON.parse(JSON.parse(Buffer.from(result.status.SuccessValue, 'base64').toString()));
        };

        expect(await callPolicy({ kind: 'transfer', amount_near: 50, signed_by: ['key', 'identity'] }))
            .to.deep.equal({ approvals: ['key', 'identity'], delay_days: 0 });
        expect(await callPolicy({ kind: 'transfer', amount_near: 5000, signed_by: ['key'] }))
            .to.deep.equal({ approvals: ['key'], delay_days: 180, veto_by: ['key', 'identity'] });
        expect(await callPolicy({ kind: 'change_policy', signed_by: ['key', 'identity'] }))
            .to.deep.equal({ approvals: ['key', 'identity'], delay_days: 30 });

        // The script that was submitted earlier is still there
        const script = await contract.callRaw(contract.accountId, 'run_script_for_account', { account_id: contract.accountId });
        expect(Buffer.from(script.status.SuccessValue, 'base64').toString()).to.equal('"4321"');
    }, 40000);

    test('should not give a pure function access to the contract', async () => {
        await contract.call(
            contract.accountId, 'submit_pure_function',
            {
                function_name: 'policy',
                script: `function policy() { env.value_return('taken over'); return {}; }`
            }
        );
        const result = await contract.callRaw(
            contract.accountId,
            'call_pure_function_for_account',
            { account_id: contract.accountId, input: '{}' },
            { gas: "300000000000000" }
        );
        expect(result.failed).to.equal(true);
        expect(JSON.stringify(result.Failure)).to.contain('TypeError');
    }, 40000);

    test('should verify signed message in javascript', async () => {
        const keyPair = contractAccountKeyPair;
        const messageToBeSigned = 'the expected message to be signed';


        const signature = await keyPair.sign(new TextEncoder().encode(messageToBeSigned));
        const signatureBase64 = btoa(String.fromCharCode(...signature.signature));

        await contract.call(
            contract.accountId,
            'submit_script',
            {
                script: `
const args = JSON.parse(env.input());
const result = env.verify_signed_message('${messageToBeSigned}', args.signature, '${contract.accountId}') ?
                    'valid' : 'invalid';
env.value_return(JSON.stringify(result));            `
            }
        );

        await contract.call(
            contract.accountId,
            'store_signing_key',
            {}
        );
        const result = await contract.view(
            'run_script_for_account_no_return',
            {
                account_id: contract.accountId,
                signature: signatureBase64
            }
        );
        expect(result).to.equal('valid');
    }, 40000);

    test('should verify signed message using ed25519_verify', { only: true }, async () => {
        /**
        * @type {KeyPair}
        */
        const keyPair = contractAccountKeyPair;
        const messageToBeSigned = 'the expected message to be signed';

        const messageBytes = new TextEncoder().encode(messageToBeSigned);
        const signature = Array.from((await keyPair.sign(messageBytes)).signature);
        const message = Array.from(messageBytes);
        const public_key = Array.from(keyPair.getPublicKey().data);

        await contract.call(
            contract.accountId,
            'submit_script',
            {
                script: `
const args = JSON.parse(env.input());
const result = env.ed25519_verify(new Uint8Array(args.signature), new Uint8Array(args.message), new Uint8Array(args.public_key));
env.value_return(JSON.stringify(result ? 'valid' : 'invalid'));
`
            }
        );

        let result = await contract.view(
            'run_script_for_account_no_return',
            {
                account_id: contract.accountId,
                message,
                signature,
                public_key
            }
        );
        expect(result).to.equal('valid');
        result = await contract.view(
            'run_script_for_account_no_return',
            {
                account_id: contract.accountId,
                message: [3, 2, 5, 1],
                signature,
                public_key
            }
        );
        expect(result).to.equal('invalid');
    }, 40000);
});
require('dotenv').config();
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const { Web3 } = require('web3');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const FormData = require('form-data');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Pinata API Configuration
const PINATA_API_URL = 'https://api.pinata.cloud';
const PINATA_GATEWAY = 'https://dweb.link/ipfs';


const pinataConfig = {
    headers: {
        'pinata_api_key': process.env.PINATA_API_KEY,
        'pinata_secret_api_key': process.env.PINATA_SECRET_API_KEY
    }
};

// Test Pinata connection
async function testPinata() {
    try {
        const response = await axios.get(`${PINATA_API_URL}/data/testAuthentication`, pinataConfig);
        console.log('Pinata connected:', response.data.message);
        return true;
    } catch (error) {
        console.warn('Pinata not available:', error.response?.data?.error || error.message);
        return false;
    }
}

// Multer configuration for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = 'uploads/';
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir);
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    }
});

// Blockchain configuration - Solo Sepolia
const NETWORK = {
    rpcUrl: `https://sepolia.infura.io/v3/${process.env.INFURA_PROJECT_ID}`,
    chainId: 11155111,
    name: 'Sepolia Testnet'
};

// Carica l'ABI dal file JSON
const CONTRACT_ABI = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'contracts/DocNotABI.json'), 'utf8')
);

// Contract address per Sepolia
const CONTRACT_ADDRESS = process.env.SEPOLIA_CONTRACT_ADDRESS;

// Helper function to get web3 and contract
function getWeb3Contract() {
    const web3 = new Web3(NETWORK.rpcUrl);

    console.log(`Using contract address ${CONTRACT_ADDRESS} on Sepolia`);

    if (!CONTRACT_ADDRESS || CONTRACT_ADDRESS === '0x0000000000000000000000000000000000000000') {
        throw new Error('Contract not deployed on Sepolia');
    }
    const contract = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);
    return { web3, contract };
}

// Helper function to calculate file hash
function calculateFileHash(buffer) {
    return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Helper function to upload to Pinata IPFS
async function uploadToPinata(filePath, fileName, documentHash) {
    try {
        const formData = new FormData();
        formData.append('file', fs.createReadStream(filePath));
        
        const metadata = JSON.stringify({
            name: fileName,
            keyvalues: {
                documentHash: documentHash,
                uploadDate: new Date().toISOString(),
                source: 'document-notarization-app'
            }
        });
        formData.append('pinataMetadata', metadata);

        const options = JSON.stringify({
            cidVersion: 1
        });
        formData.append('pinataOptions', options);

        const response = await axios.post(
            `${PINATA_API_URL}/pinning/pinFileToIPFS`,
            formData,
            {
                headers: {
                    ...pinataConfig.headers,
                    ...formData.getHeaders()
                }
            }
        );

        const result = response.data;
        console.log('File uploaded to Pinata IPFS:', result.IpfsHash);
        
        return {
            success: true,
            cid: result.IpfsHash,
            url: `${PINATA_GATEWAY}/${result.IpfsHash}`,
            pinataUrl: `https://app.pinata.cloud/pinmanager?search=${result.IpfsHash}`,
            size: result.PinSize,
            timestamp: result.Timestamp
        };
    } catch (error) {
        console.error('Pinata IPFS upload error:', error.response?.data || error.message);
        return {
            success: false,
            error: error.response?.data?.error || error.message
        };
    }
}

// Health check
app.get('/api/health', async (req, res) => {
    const pinataStatus = await testPinata();
    res.json({ 
        status: 'OK', 
        timestamp: Date.now(),
        pinata: pinataStatus ? 'connected' : 'unavailable'
    });
});

// Single signature notarization - ANY USER can use this
app.post('/api/notarize', upload.single('document'), async (req, res) => {
    let pinataResult = null;
    
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const { 
            title = '', 
            metadata = '', 
            userAddress, 
            uploadToIPFSFlag = 'false' 
        } = req.body;
        const shouldUploadToIPFS = uploadToIPFSFlag === 'true';

        if (!userAddress) {
            return res.status(400).json({ error: 'User address is required' });
        }

        if (!title.trim()) {
            return res.status(400).json({ error: 'Document title is required' });
        }

        // Calculate file hash
        const fileBuffer = fs.readFileSync(req.file.path);
        const documentHash = calculateFileHash(fileBuffer);

        // Upload to Pinata IPFS if requested
        if (shouldUploadToIPFS) {
            console.log('Uploading to Pinata IPFS...');
            pinataResult = await uploadToPinata(req.file.path, req.file.originalname, documentHash);
            
            if (!pinataResult.success) {
                console.warn('Pinata upload failed, continuing without IPFS:', pinataResult.error);
            } else {
                console.log('Successfully uploaded to Pinata:', pinataResult.cid);
            }
        }

        // Get web3 and contract
        const { web3, contract } = getWeb3Contract();

        // Check if document already exists
        const exists = await contract.methods.documentHashExists(documentHash).call();

        if (exists) {
            fs.unlinkSync(req.file.path);
            return res.status(409).json({ 
                error: 'Document already notarized',
                documentHash 
            });
        }

        // Prepare structured metadata
        const metadataObj = {
            title: title.trim(),
            description: metadata.trim() || '',
            file: {
                name: req.file.originalname,
                size: req.file.size,
                type: req.file.mimetype
            },
            blockchain: {
                network: 'sepolia',
                documentHash: documentHash
            },
            createdAt: new Date().toISOString()
        };

        // Add IPFS info if uploaded
        if (pinataResult && pinataResult.success) {
            metadataObj.ipfs = {
                provider: 'pinata',
                cid: pinataResult.cid,
                url: pinataResult.url,
                gateway: pinataResult.url,
                pinataUrl: pinataResult.pinataUrl,
                size: pinataResult.size,
                timestamp: pinataResult.timestamp
            };
        }

        const finalMetadata = JSON.stringify(metadataObj);

        // Return transaction data for MetaMask signing
        const tx = contract.methods.notarizeDocument(documentHash, finalMetadata);
        const gasEstimate = await tx.estimateGas({ from: userAddress });

        // Clean up uploaded file
        fs.unlinkSync(req.file.path);

        const response = {
            success: true,
            documentHash,
            transactionData: {
                to: contract.options.address,
                data: tx.encodeABI(),
                gas: '0x' + gasEstimate.toString(16),
                from: userAddress
            },
            network: 'sepolia'
        };

        // Add Pinata IPFS info to response if uploaded
        if (pinataResult && pinataResult.success) {
            response.ipfs = {
                provider: 'pinata',
                cid: pinataResult.cid,
                url: pinataResult.url,
                gateway: pinataResult.url,
                pinataUrl: pinataResult.pinataUrl,
                explorerUrl: `https://explore.ipld.io/#/explore/${pinataResult.cid}`
            };
        }

        res.json(response);

    } catch (error) {
        console.error('Notarization preparation error:', error);
        
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        
        res.status(500).json({ 
            error: 'Notarization preparation failed',
            details: error.message 
        });
    }
});

// Create multi-signature request - ANY USER can create and invite signers
app.post('/api/create-multisig', upload.single('document'), async (req, res) => {
    let pinataResult = null;
    
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const { 
            'multisig-title': title = '',
            'multisig-metadata': metadata = '', 
            userAddress, 
            signers, 
            requiredSignatures,
            uploadToIPFSFlag = 'false'
        } = req.body;

        const shouldUploadToIPFS = uploadToIPFSFlag === 'true';

        if (!userAddress || !signers || !requiredSignatures) {
            return res.status(400).json({ error: 'Missing required parameters' });
        }

        if (!title.trim()) {
            return res.status(400).json({ error: 'Document title is required' });
        }

        const invitedSigners = JSON.parse(signers);
        const requiredSigs = parseInt(requiredSignatures);

        // Validate signers
        if (!Array.isArray(invitedSigners) || invitedSigners.length === 0) {
            return res.status(400).json({ error: 'At least one signer must be invited' });
        }

        if (requiredSigs <= 0 || requiredSigs > invitedSigners.length) {
            return res.status(400).json({ error: 'Invalid required signatures count' });
        }

        // Validate Ethereum addresses
        for (const signerAddress of invitedSigners) {
            if (!/^0x[a-fA-F0-9]{40}$/.test(signerAddress)) {
                return res.status(400).json({ 
                    error: `Invalid Ethereum address: ${signerAddress}` 
                });
            }
        }

        // Calculate file hash
        const fileBuffer = fs.readFileSync(req.file.path);
        const documentHash = calculateFileHash(fileBuffer);

        // Upload to Pinata IPFS if requested
        if (shouldUploadToIPFS) {
            console.log('Uploading to Pinata IPFS...');
            pinataResult = await uploadToPinata(req.file.path, req.file.originalname, documentHash);
            
            if (!pinataResult.success) {
                console.warn('Pinata upload failed, continuing without IPFS:', pinataResult.error);
            } else {
                console.log('Successfully uploaded to Pinata:', pinataResult.cid);
            }
        }

        // Get web3 and contract
        const { web3, contract } = getWeb3Contract();

        // Check if document already exists
        const exists = await contract.methods.documentHashExists(documentHash).call();
        if (exists) {
            fs.unlinkSync(req.file.path);
            return res.status(409).json({ 
                error: 'Document already notarized',
                documentHash 
            });
        }

        // Prepare structured metadata
        const metadataObj = {
            title: title.trim(),
            description: metadata.trim() || '',
            file: {
                name: req.file.originalname,
                size: req.file.size,
                type: req.file.mimetype
            },
            blockchain: {
                network: 'sepolia',
                documentHash: documentHash
            },
            createdAt: new Date().toISOString()
        };

        // Add IPFS info if uploaded
        if (pinataResult && pinataResult.success) {
            metadataObj.ipfs = {
                provider: 'pinata',
                cid: pinataResult.cid,
                url: pinataResult.url,
                gateway: pinataResult.url,
                pinataUrl: pinataResult.pinataUrl,
                size: pinataResult.size,
                timestamp: pinataResult.timestamp
            };
        }

        const finalMetadata = JSON.stringify(metadataObj);

        // Prepare transaction
        const tx = contract.methods.requestMultiSigNotarization(
            documentHash, 
            finalMetadata, 
            invitedSigners, 
            requiredSigs
        );
        const gasEstimate = await tx.estimateGas({ from: userAddress });

        // Clean up uploaded file
        fs.unlinkSync(req.file.path);

        const response = {
            success: true,
            documentHash,
            invitedSigners,
            requiredSignatures: requiredSigs,
            transactionData: {
                to: contract.options.address,
                data: tx.encodeABI(),
                gas: '0x' + gasEstimate.toString(16),
                from: userAddress
            }
        };

        // Add Pinata IPFS info to response if uploaded
        if (pinataResult && pinataResult.success) {
            response.ipfs = {
                provider: 'pinata',
                cid: pinataResult.cid,
                url: pinataResult.url,
                gateway: pinataResult.url,
                pinataUrl: pinataResult.pinataUrl,
                explorerUrl: `https://explore.ipld.io/#/explore/${pinataResult.cid}`
            };
        }

        res.json(response);

    } catch (error) {
        console.error('Multi-sig creation error:', error);
        
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        
        res.status(500).json({ 
            error: 'Multi-sig creation failed',
            details: error.message 
        });
    }
});

// Get user's pending requests (requests created by user)
app.get('/api/my-requests/:address', async (req, res) => {
    try {
        const { address } = req.params;

        if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
            return res.status(400).json({ error: 'Invalid Ethereum address' });
        }

        const { contract } = getWeb3Contract();

        // Get user's pending requests using the contract method
        const requestIds = await contract.methods.getUserPendingRequests(address).call();
        
        const requests = [];

        for (const requestId of requestIds) {
            try {
                const requestDetails = await contract.methods.getPendingNotarization(requestId).call();
                const signingStatus = await contract.methods.getSigningStatus(requestId).call();
                
                requests.push({
                    pendingId: requestId.toString(),
                    documentHash: requestDetails.documentHash,
                    metadata: requestDetails.metadata,
                    requester: requestDetails.requester,
                    invitedSigners: requestDetails.invitedSigners,
                    signaturesCount: parseInt(requestDetails.signaturesCount),
                    requiredSignatures: parseInt(requestDetails.requiredSignatures),
                    timestamp: parseInt(requestDetails.timestamp),
                    executed: requestDetails.executed,
                    expired: requestDetails.expired,
                    signingStatus: {
                        invitedSigners: signingStatus.invitedSigners,
                        signed: signingStatus.signed,
                        signaturesCount: parseInt(signingStatus.signaturesCount),
                        requiredSignatures: parseInt(signingStatus.requiredSignatures)
                    }
                });
            } catch (error) {
                console.error(`Error getting details for request ${requestId}:`, error);
            }
        }

        res.json({
            count: requests.length,
            requests: requests
        });

    } catch (error) {
        console.error('Get user requests error:', error);
        res.status(500).json({ 
            error: 'Failed to get user requests',
            details: error.message 
        });
    }
});

// Get user's invitations (requests where user was invited to sign)
app.get('/api/invitations/:address', async (req, res) => {
    try {
        const { address } = req.params;

        if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
            return res.status(400).json({ error: 'Invalid Ethereum address' });
        }

        const { contract } = getWeb3Contract();

        // Get user's invitations using the contract method
        const invitationIds = await contract.methods.getUserInvitations(address).call();
        
        const invitations = [];

        for (const invitationId of invitationIds) {
            try {
                const invitationDetails = await contract.methods.getPendingNotarization(invitationId).call();
                const hasSigned = await contract.methods.hasSigned(invitationId, address).call();
                const signingStatus = await contract.methods.getSigningStatus(invitationId).call();
                
                invitations.push({
                    pendingId: invitationId.toString(),
                    documentHash: invitationDetails.documentHash,
                    metadata: invitationDetails.metadata,
                    requester: invitationDetails.requester,
                    invitedSigners: invitationDetails.invitedSigners,
                    signaturesCount: parseInt(invitationDetails.signaturesCount),
                    requiredSignatures: parseInt(invitationDetails.requiredSignatures),
                    timestamp: parseInt(invitationDetails.timestamp),
                    executed: invitationDetails.executed,
                    expired: invitationDetails.expired,
                    hasSigned: hasSigned,
                    signingStatus: {
                        invitedSigners: signingStatus.invitedSigners,
                        signed: signingStatus.signed,
                        signaturesCount: parseInt(signingStatus.signaturesCount),
                        requiredSignatures: parseInt(signingStatus.requiredSignatures)
                    }
                });
            } catch (error) {
                console.error(`Error getting details for invitation ${invitationId}:`, error);
            }
        }

        res.json({
            count: invitations.length,
            invitations: invitations
        });

    } catch (error) {
        console.error('Get user invitations error:', error);
        res.status(500).json({ 
            error: 'Failed to get user invitations',
            details: error.message 
        });
    }
});

// FIXED: Sign invitation - Use contract validation instead of backend validation
app.post('/api/sign-invitation', async (req, res) => {
    try {
        const { pendingId, userAddress } = req.body;

        if (!pendingId || !userAddress) {
            return res.status(400).json({ error: 'Missing required parameters' });
        }

        const { contract } = getWeb3Contract();

        // Get pending notarization details
        const pendingDetails = await contract.methods.getPendingNotarization(pendingId).call();
        
        // Basic checks
        if (!pendingDetails.documentHash || pendingDetails.documentHash === '') {
            return res.status(404).json({ 
                error: 'Pending request not found'
            });
        }

        // Check if already executed
        if (pendingDetails.executed) {
            return res.status(409).json({ 
                error: 'This request has already been executed'
            });
        }

        // Check if expired
        if (pendingDetails.expired) {
            return res.status(410).json({ 
                error: 'This request has expired'
            });
        }

        // Check if already signed
        const hasSigned = await contract.methods.hasSigned(pendingId, userAddress).call();
        if (hasSigned) {
            return res.status(409).json({ 
                error: 'You have already signed this request'
            });
        }

        // Prepare transaction - Let the contract validate if user is invited
        // The contract will revert with "Not invited" if user is not in the list
        const tx = contract.methods.signNotarization(pendingId);
        
        try {
            const gasEstimate = await tx.estimateGas({ from: userAddress });
            
            res.json({
                success: true,
                pendingId: pendingId,
                transactionData: {
                    to: contract.options.address,
                    data: tx.encodeABI(),
                    gas: '0x' + gasEstimate.toString(16),
                    from: userAddress
                }
            });
        } catch (gasError) {
            // If gas estimation fails, it's likely because the contract would revert
            // This means the user is not invited or there's another validation issue
            console.error('Gas estimation failed:', gasError);
            
            if (gasError.message.includes('Not invited')) {
                return res.status(403).json({ 
                    error: 'You were not invited to sign this document'
                });
            } else if (gasError.message.includes('Already signed')) {
                return res.status(409).json({ 
                    error: 'You have already signed this request'
                });
            } else if (gasError.message.includes('Expired')) {
                return res.status(410).json({ 
                    error: 'This request has expired'
                });
            } else if (gasError.message.includes('Already executed')) {
                return res.status(409).json({ 
                    error: 'This request has already been executed'
                });
            } else {
                return res.status(400).json({ 
                    error: 'Transaction would fail',
                    details: gasError.message
                });
            }
        }

    } catch (error) {
        console.error('Sign invitation error:', error);
        res.status(500).json({ 
            error: 'Sign invitation failed',
            details: error.message 
        });
    }
});

// Cancel request - ONLY requester can cancel their own requests
app.post('/api/cancel-request', async (req, res) => {
    try {
        const { pendingId, userAddress } = req.body;

        if (!pendingId || !userAddress) {
            return res.status(400).json({ error: 'Missing required parameters' });
        }

        const { contract } = getWeb3Contract();

        // Get pending notarization details
        const pendingDetails = await contract.methods.getPendingNotarization(pendingId).call();
        
        // Check if user is the requester
        if (pendingDetails.requester.toLowerCase() !== userAddress.toLowerCase()) {
            return res.status(403).json({ 
                error: 'Only the requester can cancel this request'
            });
        }

        // Check if already executed
        if (pendingDetails.executed) {
            return res.status(409).json({ 
                error: 'Cannot cancel an already executed request'
            });
        }

        // Prepare transaction
        const tx = contract.methods.cancelMultiSigRequest(pendingId);
        const gasEstimate = await tx.estimateGas({ from: userAddress });

        res.json({
            success: true,
            pendingId: pendingId,
            transactionData: {
                to: contract.options.address,
                data: tx.encodeABI(),
                gas: '0x' + gasEstimate.toString(16),
                from: userAddress
            }
        });

    } catch (error) {
        console.error('Cancel request error:', error);
        res.status(500).json({ 
            error: 'Cancel request failed',
            details: error.message 
        });
    }
});

// Confirm transaction after MetaMask signing
app.post('/api/confirm-transaction', async (req, res) => {
    try {
        const { transactionHash, type, documentHash, pendingId } = req.body;

        if (!transactionHash) {
            return res.status(400).json({ error: 'Transaction hash is required' });
        }

        const { web3, contract } = getWeb3Contract();
        
        let receipt = null;
        let attempts = 0;
        const maxAttempts = 60;
        
        console.log(`Waiting for transaction confirmation: ${transactionHash}`);
        
        while (!receipt && attempts < maxAttempts) {
            try {
                receipt = await web3.eth.getTransactionReceipt(transactionHash);
                if (receipt) {
                    console.log(`Transaction confirmed in block ${receipt.blockNumber}`);
                    break;
                }
            } catch (error) {
                if (error.code === 430 || error.message.includes('Transaction not found')) {
                    console.log(`Attempt ${attempts + 1}/${maxAttempts}: Transaction still pending...`);
                } else {
                    console.error('Unexpected error while checking transaction:', error.message);
                }
            }
            
            attempts++;
            await new Promise(resolve => setTimeout(resolve, 1000));
        }

        if (!receipt) {
            console.log(`Transaction ${transactionHash} not confirmed after ${maxAttempts} seconds`);
            return res.status(408).json({ 
                error: 'Transaction confirmation timed out',
                message: 'The transaction may still be pending. Please check your wallet or try again later.',
                transactionHash: transactionHash
            });
        }

        const response = {
            success: true,
            transactionHash: receipt.transactionHash,
            blockNumber: receipt.blockNumber.toString(),
            gasUsed: receipt.gasUsed.toString(),
            network: 'sepolia',
            timestamp: Date.now(),
            type: type
        };

        // Add specific data based on transaction type
        if (type === 'notarize' && documentHash) {
            // Get tokenId from transaction logs for notarization
            let tokenId = null;
            if (receipt.logs && receipt.logs.length > 0) {
                const documentNotarizedTopic = web3.utils.keccak256('DocumentNotarized(uint256,string,address,uint256,bool,address[])');
                const documentLog = receipt.logs.find(log => log.topics[0] === documentNotarizedTopic);
                
                if (documentLog) {
                    tokenId = web3.utils.hexToNumber(documentLog.topics[1]);
                }
            }
            
            response.documentHash = documentHash;
            response.tokenId = tokenId;
        } else if (type === 'multisig-request') {
            // Get pendingId from transaction logs for multi-sig request
            let newPendingId = null;
            if (receipt.logs && receipt.logs.length > 0) {
                const multisigRequestedTopic = web3.utils.keccak256('MultiSigRequested(uint256,string,address,address[],uint256)');
                const requestLog = receipt.logs.find(log => log.topics[0] === multisigRequestedTopic);
                
                if (requestLog) {
                    newPendingId = web3.utils.hexToNumber(requestLog.topics[1]);
                }
            }
            
            response.pendingId = newPendingId;
        } else if (type === 'sign' && pendingId) {
            response.pendingId = pendingId;
        } else if (type === 'cancel' && pendingId) {
            response.pendingId = pendingId;
        }

        // Check transaction status
        if (receipt.status === 1n || receipt.status === '0x1' || receipt.status === true || receipt.status === 1) {
            console.log('Transaction successful:', response);
            res.json(response);
        } else {
            console.log('Transaction failed - status:', receipt.status);
            res.status(400).json({ 
                error: 'Transaction failed',
                transactionHash: receipt.transactionHash,
                blockNumber: receipt.blockNumber.toString(),
                gasUsed: receipt.gasUsed.toString(),
                status: receipt.status.toString()
            });
        }

    } catch (error) {
        console.error('Transaction confirmation error:', error);
        res.status(500).json({ 
            error: 'Transaction confirmation failed',
            details: error.message 
        });
    }
});

// Verify document
app.post('/api/verify', upload.single('document'), async (req, res) => {
    try {
        const { documentHash: providedHash } = req.body;
        let documentHash = providedHash;

        if (req.file) {
            const fileBuffer = fs.readFileSync(req.file.path);
            documentHash = calculateFileHash(fileBuffer);
            fs.unlinkSync(req.file.path);
        }

        if (!documentHash) {
            return res.status(400).json({ 
                error: 'Either file or document hash is required' 
            });
        }

        const { contract, web3 } = getWeb3Contract();
        const result = await contract.methods.verifyDocument(documentHash).call();
        
        const exists = result.exists || result[0];

        if (!exists) {
            return res.json({
                exists: false,
                documentHash,
                message: 'Document not found in blockchain'
            });
        }

        const tokenId = result.tokenId || result[1];
        const notarizer = result.notarizer || result[2];
        const timestamp = result.timestamp || result[3];
        const metadata = result.metadata || result[4];
        const isMultiSig = result.isMultiSig || result[5];
        const signers = result.signers || result[6];

        let parsedMetadata = null;
        let ipfsInfo = null;

        try {
            parsedMetadata = JSON.parse(metadata);
            if (parsedMetadata.ipfs) {
                ipfsInfo = parsedMetadata.ipfs;
            }
        } catch (e) {
            parsedMetadata = { description: metadata };
        }

        // Recupera l'hash della transazione dal tokenId (se esiste)
        let transactionHash = null;
        try {
            const transferEvents = await contract.getPastEvents('Transfer', {
                filter: { tokenId: tokenId.toString() },
                fromBlock: 0,
                toBlock: 'latest'
            });
            if (transferEvents.length > 0) {
                transactionHash = transferEvents[0].transactionHash;
            }
        } catch (e) {
            // Ignora errori, non bloccare la risposta
        }

        const response = {
            exists: true,
            documentHash,
            tokenId: tokenId.toString(),
            notarizer,
            timestamp: parseInt(timestamp.toString()),
            metadata: parsedMetadata,
            isMultiSig: isMultiSig,
            signers: signers,
            network: 'sepolia',
            transactionHash // <-- aggiunto qui
        };

        if (ipfsInfo) {
            response.ipfs = ipfsInfo;
        }

        res.json(response);

    } catch (error) {
        console.error('Verification error:', error);
        
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        
        res.status(500).json({ 
            error: 'Verification failed',
            details: error.message 
        });
    }
});

// Get user documents (UPDATED: include documents where user is a signer)
app.get('/api/user-documents/:address', async (req, res) => {
    try {
        const { address } = req.params;

        if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
            return res.status(400).json({ error: 'Invalid Ethereum address' });
        }

        const { web3, contract } = getWeb3Contract();
        
        // Get user's token balance (documents owned)
        const balance = await contract.methods.balanceOf(address).call();
        const tokenCount = parseInt(balance.toString());

        const documents = [];

        // Get owned documents
        for (let i = 0; i < tokenCount; i++) {
            try {
                const tokenId = await contract.methods.tokenOfOwnerByIndex(address, i).call();
                const docDetails = await contract.methods.getDocument(tokenId).call();
                
                let parsedMetadata = null;
                let ipfsInfo = null;
                
                try {
                    parsedMetadata = JSON.parse(docDetails.metadata || docDetails[3] || '{}');
                    if (parsedMetadata.ipfs) {
                        ipfsInfo = parsedMetadata.ipfs;
                    }
                } catch (e) {
                    parsedMetadata = { description: docDetails.metadata || docDetails[3] };
                }
                
                const doc = {
                    tokenId: tokenId.toString(),
                    hash: docDetails.documentHash || docDetails[0],
                    notarizer: docDetails.notarizer || docDetails[1],
                    timestamp: parseInt((docDetails.timestamp || docDetails[2]).toString()),
                    metadata: parsedMetadata,
                    isMultiSig: docDetails.isMultiSig || docDetails[4],
                    signers: docDetails.signers || docDetails[5],
                    relationshipType: 'owner' // User owns this NFT
                };
                
                if (ipfsInfo) {
                    doc.ipfs = ipfsInfo;
                }
                
                documents.push(doc);
            } catch (error) {
                console.error(`Error getting owned token ${i} for ${address}:`, error);
            }
        }

        // Get documents where user is a signer (but not owner)
        try {
            // Get total token supply to check all documents
            const totalSupply = await contract.methods.totalSupply().call();
            const totalTokens = parseInt(totalSupply.toString());

            for (let tokenId = 1; tokenId <= totalTokens; tokenId++) {
                try {
                    // Skip if user already owns this token
                    const owner = await contract.methods.ownerOf(tokenId).call();
                    if (owner.toLowerCase() === address.toLowerCase()) {
                        continue;
                    }

                    const docDetails = await contract.methods.getDocument(tokenId).call();
                    const isMultiSig = docDetails.isMultiSig || docDetails[4];
                    const signers = docDetails.signers || docDetails[5];

                    // Check if user is among the signers
                    if (isMultiSig && signers && signers.length > 0) {
                        const userIsSigner = signers.some(signer => 
                            signer.toLowerCase() === address.toLowerCase()
                        );

                        if (userIsSigner) {
                            let parsedMetadata = null;
                            let ipfsInfo = null;
                            
                            try {
                                parsedMetadata = JSON.parse(docDetails.metadata || docDetails[3] || '{}');
                                if (parsedMetadata.ipfs) {
                                    ipfsInfo = parsedMetadata.ipfs;
                                }
                            } catch (e) {
                                parsedMetadata = { description: docDetails.metadata || docDetails[3] };
                            }

                            const doc = {
                                tokenId: tokenId.toString(),
                                hash: docDetails.documentHash || docDetails[0],
                                notarizer: docDetails.notarizer || docDetails[1],
                                timestamp: parseInt((docDetails.timestamp || docDetails[2]).toString()),
                                metadata: parsedMetadata,
                                isMultiSig: true,
                                signers: signers,
                                relationshipType: 'signer' // User signed this document
                            };
                            
                            if (ipfsInfo) {
                                doc.ipfs = ipfsInfo;
                            }
                            
                            documents.push(doc);
                        }
                    }
                } catch (error) {
                    // Token might not exist or other error, skip
                    if (!error.message.includes('Token not found')) {
                        console.error(`Error checking token ${tokenId} for signer ${address}:`, error);
                    }
                }
            }
        } catch (error) {
            console.error('Error checking signed documents:', error);
        }

        // Sort documents by timestamp (most recent first)
        documents.sort((a, b) => b.timestamp - a.timestamp);

        res.json({
            address,
            documents,
            count: documents.length,
            ownedCount: documents.filter(d => d.relationshipType === 'owner').length,
            signedCount: documents.filter(d => d.relationshipType === 'signer').length,
            network: 'sepolia'
        });

    } catch (error) {
        console.error('User documents error:', error);
        res.status(500).json({ 
            error: 'Failed to fetch user documents',
            details: error.message 
        });
    }
});

// Get network info
app.get('/api/networks', (req, res) => {
    res.json({ 
        network: {
            key: 'sepolia',
            name: NETWORK.name,
            chainId: NETWORK.chainId,
            contractAddress: CONTRACT_ADDRESS
        }
    });
});

// IPFS endpoints
app.get('/api/pinata/files', async (req, res) => {
    try {
        const response = await axios.get(
            `${PINATA_API_URL}/data/pinList?status=pinned&pageLimit=100`,
            pinataConfig
        );

        const files = response.data.rows.map(pin => ({
            cid: pin.ipfs_pin_hash,
            name: pin.metadata.name || 'Unknown',
            size: pin.size,
            pinDate: pin.date_pinned,
            url: `${PINATA_GATEWAY}/${pin.ipfs_pin_hash}`,
            metadata: pin.metadata
        }));

        res.json({
            success: true,
            count: files.length,
            files: files
        });

    } catch (error) {
        console.error('Pinata files list error:', error.response?.data || error.message);
        res.status(500).json({ 
            error: 'Failed to get pinned files',
            details: error.response?.data?.error || error.message 
        });
    }
});

app.delete('/api/pinata/unpin/:cid', async (req, res) => {
    try {
        const { cid } = req.params;
        
        if (!cid) {
            return res.status(400).json({ error: 'IPFS CID is required' });
        }

        await axios.delete(
            `${PINATA_API_URL}/pinning/unpin/${cid}`,
            pinataConfig
        );
        
        res.json({
            success: true,
            message: 'File unpinned successfully',
            cid: cid
        });

    } catch (error) {
        console.error('Pinata unpin error:', error.response?.data || error.message);
        res.status(500).json({ 
            error: 'Failed to unpin file',
            details: error.response?.data?.error || error.message 
        });
    }
});

app.get('/api/ipfs/:cid', async (req, res) => {
    try {
        const { cid } = req.params;
        
        if (!cid) {
            return res.status(400).json({ error: 'IPFS CID is required' });
        }

        res.redirect(`${PINATA_GATEWAY}/${cid}`);

    } catch (error) {
        console.error('IPFS retrieval error:', error);
        res.status(500).json({ 
            error: 'Failed to retrieve from IPFS',
            details: error.message 
        });
    }
});

// Serve frontend
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Server error:', error);
    res.status(500).json({ 
        error: 'Internal server error',
        details: error.message 
    });
});

// Start server
app.listen(PORT, async () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Network: ${NETWORK.name} (Chain ID: ${NETWORK.chainId})`);
    console.log(`Contract Address: ${CONTRACT_ADDRESS}`);
    
    const pinataConnected = await testPinata();
    console.log(`Pinata IPFS Status: ${pinataConnected ? 'Connected' : 'Not available'}`);
    
    if (!pinataConnected) {
        console.log('Pinata is optional - app will work without it');
        console.log('Make sure to set PINATA_API_KEY and PINATA_SECRET_API_KEY in .env file');
    }
});
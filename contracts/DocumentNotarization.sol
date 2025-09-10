// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";

contract DocumentNotarization is ERC721, ERC721Enumerable{
    struct Document {
        string documentHash;
        uint256 timestamp;
        string metadata;
        address[] signers;
        bool isMultiSig;
    }

    struct PendingRequest {
        string documentHash;
        string metadata;
        address requester;
        address[] invitedSigners;
        mapping(address => bool) hasSigned;
        uint256 signaturesCount;
        uint256 requiredSignatures;
        uint256 timestamp;
        bool executed;
    }

    mapping(uint256 => Document) private documents;
    mapping(string => uint256) private hashToTokenId;
    mapping(uint256 => PendingRequest) private pendingRequests;

    uint256 private _tokenIdCounter;
    uint256 private _pendingIdCounter;
    uint256 public constant PENDING_TIMEOUT = 7 days;

    event DocumentNotarized(
        uint256 indexed tokenId,
        string indexed documentHash,
        address indexed requester,
        uint256 timestamp,
        bool isMultiSig,
        address[] signers
    );

    event MultiSigRequested(
        uint256 indexed pendingId,
        string indexed documentHash,
        address indexed requester,
        address[] invitedSigners,
        uint256 requiredSignatures
    );

    event RequestSigned(
        uint256 indexed pendingId,
        address indexed signer,
        uint256 signaturesCount
    );

    constructor() ERC721("DocumentNotarization", "DOCNFT") {}

    function notarizeDocument(string memory _documentHash, string memory _metadata) external {
        require(bytes(_documentHash).length > 0, "Empty hash");
        require(hashToTokenId[_documentHash] == 0, "Already exists");

        uint256 tokenId = ++_tokenIdCounter;
        _safeMint(msg.sender, tokenId);

        documents[tokenId] = Document({
            documentHash: _documentHash,
            timestamp: block.timestamp,
            metadata: _metadata,
            signers: new address[](0),
            isMultiSig: false
        });

        hashToTokenId[_documentHash] = tokenId;
        emit DocumentNotarized(tokenId, _documentHash, msg.sender, block.timestamp, false, new address[](0));
    }

    function requestMultiSigNotarization(
        string memory _documentHash,
        string memory _metadata,
        address[] memory _invitedSigners,
        uint256 _requiredSignatures
    ) external returns (uint256) {
        require(bytes(_documentHash).length > 0, "Empty hash");
        require(hashToTokenId[_documentHash] == 0, "Already exists");
        require(_invitedSigners.length > 0, "No signers");
        require(_requiredSignatures > 0 && _requiredSignatures <= _invitedSigners.length, "Invalid required sigs");

        uint256 pendingId = ++_pendingIdCounter;
        PendingRequest storage pending = pendingRequests[pendingId];
        
        pending.documentHash = _documentHash;
        pending.metadata = _metadata;
        pending.requester = msg.sender;
        pending.requiredSignatures = _requiredSignatures;
        pending.timestamp = block.timestamp;

        for (uint256 i = 0; i < _invitedSigners.length; i++) {
            require(_invitedSigners[i] != address(0), "Invalid address");
            pending.invitedSigners.push(_invitedSigners[i]);
        }

        emit MultiSigRequested(pendingId, _documentHash, msg.sender, _invitedSigners, _requiredSignatures);
        return pendingId;
    }

    function signNotarization(uint256 _pendingId) external {
        PendingRequest storage pending = pendingRequests[_pendingId];
        
        require(pending.timestamp > 0, "Not found");
        require(!pending.executed, "Already executed");
        require(block.timestamp <= pending.timestamp + PENDING_TIMEOUT, "Expired");
        require(!pending.hasSigned[msg.sender], "Already signed");

        bool isInvited = false;
        for (uint256 i = 0; i < pending.invitedSigners.length; i++) {
            if (pending.invitedSigners[i] == msg.sender) {
                isInvited = true;
                break;
            }
        }
        require(isInvited, "Not invited");

        pending.hasSigned[msg.sender] = true;
        pending.signaturesCount++;

        emit RequestSigned(_pendingId, msg.sender, pending.signaturesCount);

        if (pending.signaturesCount >= pending.requiredSignatures) {
            _executeMultiSig(_pendingId);
        }
    }

    function _executeMultiSig(uint256 _pendingId) internal {
        PendingRequest storage pending = pendingRequests[_pendingId];
        pending.executed = true;

        uint256 tokenId = ++_tokenIdCounter;
        _safeMint(pending.requester, tokenId);

        address[] memory actualSigners = new address[](pending.signaturesCount);
        uint256 signerIndex = 0;
        
        for (uint256 i = 0; i < pending.invitedSigners.length; i++) {
            if (pending.hasSigned[pending.invitedSigners[i]]) {
                actualSigners[signerIndex++] = pending.invitedSigners[i];
            }
        }

        documents[tokenId] = Document({
            documentHash: pending.documentHash,
            timestamp: block.timestamp,
            metadata: pending.metadata,
            signers: actualSigners,
            isMultiSig: true
        });

        hashToTokenId[pending.documentHash] = tokenId;
        emit DocumentNotarized(tokenId, pending.documentHash, pending.requester, block.timestamp, true, actualSigners);
    }

    function cancelMultiSigRequest(uint256 _pendingId) external {
        PendingRequest storage pending = pendingRequests[_pendingId];
        require(pending.requester == msg.sender, "Not requester");
        require(!pending.executed, "Already executed");
        pending.executed = true;
    }

    // View functions optimized
    function verifyDocument(string memory _documentHash) external view returns (
        bool exists,
        uint256 tokenId,
        address notarizer,
        uint256 timestamp,
        string memory metadata,
        bool isMultiSig,
        address[] memory signers
    ) {
        tokenId = hashToTokenId[_documentHash];
        if (tokenId == 0) return (false, 0, address(0), 0, "", false, new address[](0));
        
        Document memory doc = documents[tokenId];
        return (true, tokenId, ownerOf(tokenId), doc.timestamp, doc.metadata, doc.isMultiSig, doc.signers);
    }

    function getPendingNotarization(uint256 _pendingId) external view returns (
        string memory documentHash,
        string memory metadata,
        address requester,
        address[] memory invitedSigners,
        uint256 signaturesCount,
        uint256 requiredSignatures,
        uint256 timestamp,
        bool executed,
        bool expired
    ) {
        PendingRequest storage pending = pendingRequests[_pendingId];
        return (
            pending.documentHash,
            pending.metadata,
            pending.requester,
            pending.invitedSigners,
            pending.signaturesCount,
            pending.requiredSignatures,
            pending.timestamp,
            pending.executed,
            block.timestamp > pending.timestamp + PENDING_TIMEOUT
        );
    }

    function hasSigned(uint256 _pendingId, address _signer) external view returns (bool) {
        return pendingRequests[_pendingId].hasSigned[_signer];
    }

    function documentHashExists(string memory _documentHash) external view returns (bool) {
        return hashToTokenId[_documentHash] != 0;
    }

    function getDocument(uint256 tokenId) external view returns (
        string memory documentHash,
        address notarizer,
        uint256 timestamp,
        string memory metadata,
        bool isMultiSig,
        address[] memory signers
    ) {
        require(_ownerOf(tokenId) != address(0), "Token not found");
        Document memory doc = documents[tokenId];
        return (doc.documentHash, ownerOf(tokenId), doc.timestamp, doc.metadata, doc.isMultiSig, doc.signers);
    }

    // Simplified user functions
    function getUserPendingRequests(address _user) external view returns (uint256[] memory) {
        uint256[] memory temp = new uint256[](_pendingIdCounter);
        uint256 count = 0;
        
        for (uint256 i = 1; i <= _pendingIdCounter; i++) {
            if (pendingRequests[i].requester == _user && 
                !pendingRequests[i].executed &&
                block.timestamp <= pendingRequests[i].timestamp + PENDING_TIMEOUT) {
                temp[count++] = i;
            }
        }
        
        uint256[] memory result = new uint256[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = temp[i];
        }
        return result;
    }

    function getUserInvitations(address _user) external view returns (uint256[] memory) {
        uint256[] memory temp = new uint256[](_pendingIdCounter);
        uint256 count = 0;
        
        for (uint256 i = 1; i <= _pendingIdCounter; i++) {
            PendingRequest storage pending = pendingRequests[i];
            
            if (!pending.executed && 
                block.timestamp <= pending.timestamp + PENDING_TIMEOUT &&
                !pending.hasSigned[_user]) {
                
                for (uint256 j = 0; j < pending.invitedSigners.length; j++) {
                    if (pending.invitedSigners[j] == _user) {
                        temp[count++] = i;
                        break;
                    }
                }
            }
        }
        
        uint256[] memory result = new uint256[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = temp[i];
        }
        return result;
    }

    function getSigningStatus(uint256 _pendingId) external view returns (
        address[] memory invitedSigners,
        bool[] memory signed,
        uint256 signaturesCount,
        uint256 requiredSignatures
    ) {
        PendingRequest storage pending = pendingRequests[_pendingId];
        
        invitedSigners = pending.invitedSigners;
        signed = new bool[](invitedSigners.length);
        
        for (uint256 i = 0; i < invitedSigners.length; i++) {
            signed[i] = pending.hasSigned[invitedSigners[i]];
        }
        
        return (invitedSigners, signed, pending.signaturesCount, pending.requiredSignatures);
    }

    // Required overrides
    function supportsInterface(bytes4 interfaceId) public view override(ERC721, ERC721Enumerable) returns (bool) {
        return super.supportsInterface(interfaceId);
    }

    function _increaseBalance(address account, uint128 value) internal override(ERC721, ERC721Enumerable) {
        super._increaseBalance(account, value);
    }

    function _update(address to, uint256 tokenId, address auth) internal override(ERC721, ERC721Enumerable) returns (address) {
        return super._update(to, tokenId, auth);
    }
}
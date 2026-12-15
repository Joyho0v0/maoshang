import type { components } from '../2.2.0-review/types.js';
import type { RuntimeValidator } from '../2.2.0-review/runtime-validator.js';
export type ContractResponse<T, S extends number, H extends Record<string, unknown> = Record<string, string>> = { readonly status: S; readonly data: T; readonly headers: Readonly<H> };
export interface GeneratedV2ClientOptions { readonly baseUrl?: string; readonly fetch?: typeof globalThis.fetch; readonly validator: RuntimeValidator; }
export const operations = {
  "getCsrfTokenV2": {
    "operationId": "getCsrfTokenV2",
    "method": "GET",
    "path": "/auth/csrf",
    "parameters": [],
    "responses": {
      "200": {
        "schema": "CsrfToken",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getCurrentSessionV2": {
    "operationId": "getCurrentSessionV2",
    "method": "GET",
    "path": "/auth/sessions/current",
    "parameters": [],
    "responses": {
      "200": {
        "schema": "Session",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getCommandStatusV2": {
    "operationId": "getCommandStatusV2",
    "method": "GET",
    "path": "/commands/status",
    "parameters": [
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Command-Operation",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/CommandOperationIdV2"
        },
        "$ref": "#/components/parameters/CommandOperationHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "CommandStatus",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": false,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listProductsV2": {
    "operationId": "listProductsV2",
    "method": "GET",
    "path": "/products",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "ACTIVE",
            "INACTIVE"
          ]
        },
        "$ref": "#/components/parameters/ProductStatusFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/ProductSortV2"
        },
        "$ref": "#/components/parameters/ProductSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "ProductPage",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "PRODUCT",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "ACTIVE",
        "INACTIVE"
      ],
      "collation": "C",
      "tieBreaker": "id"
    }
  },
  "createProductV2": {
    "operationId": "createProductV2",
    "method": "POST",
    "path": "/products",
    "requestSchema": "ProductCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "ProductV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getProductV2": {
    "operationId": "getProductV2",
    "method": "GET",
    "path": "/products/{id}",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "ProductV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "updateProductV2": {
    "operationId": "updateProductV2",
    "method": "PATCH",
    "path": "/products/{id}",
    "requestSchema": "ProductUpdateRequestV2",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "ProductV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listSkusV2": {
    "operationId": "listSkusV2",
    "method": "GET",
    "path": "/skus",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "ACTIVE",
            "INACTIVE"
          ]
        },
        "$ref": "#/components/parameters/SkuStatusFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/SkuSortV2"
        },
        "$ref": "#/components/parameters/SkuSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SkuPage",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "SKU",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "ACTIVE",
        "INACTIVE"
      ],
      "collation": "C",
      "tieBreaker": "id"
    }
  },
  "createSkuV2": {
    "operationId": "createSkuV2",
    "method": "POST",
    "path": "/skus",
    "requestSchema": "SkuCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "SkuV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getSkuV2": {
    "operationId": "getSkuV2",
    "method": "GET",
    "path": "/skus/{id}",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SkuV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "updateSkuV2": {
    "operationId": "updateSkuV2",
    "method": "PATCH",
    "path": "/skus/{id}",
    "requestSchema": "SkuUpdateRequestV2",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SkuV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listOrdersV2": {
    "operationId": "listOrdersV2",
    "method": "GET",
    "path": "/orders",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "DRAFT",
            "CONFIRMED",
            "FULFILLED",
            "CANCELLED"
          ]
        },
        "$ref": "#/components/parameters/OrderStatusFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/OrderSortV2"
        },
        "$ref": "#/components/parameters/OrderSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "OrderPage",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "ORDER",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "DRAFT",
        "CONFIRMED",
        "FULFILLED",
        "CANCELLED"
      ],
      "collation": "C",
      "tieBreaker": "id"
    }
  },
  "createOrderV2": {
    "operationId": "createOrderV2",
    "method": "POST",
    "path": "/orders",
    "requestSchema": "OrderCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "OrderV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getOrderV2": {
    "operationId": "getOrderV2",
    "method": "GET",
    "path": "/orders/{id}",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "OrderV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "updateOrderV2": {
    "operationId": "updateOrderV2",
    "method": "PATCH",
    "path": "/orders/{id}",
    "requestSchema": "OrderUpdateRequestV2",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "OrderV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "transitionOrderV2": {
    "operationId": "transitionOrderV2",
    "method": "POST",
    "path": "/orders/{id}/transitions",
    "requestSchema": "OrderTransitionRequestV2",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "OrderV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getFileStatusV2": {
    "operationId": "getFileStatusV2",
    "method": "GET",
    "path": "/files/{fileId}",
    "parameters": [
      {
        "name": "fileId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/FileId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "FileStatusV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "createFileDownloadIntentV2": {
    "operationId": "createFileDownloadIntentV2",
    "method": "POST",
    "path": "/files/{fileId}/download-intents",
    "parameters": [
      {
        "name": "fileId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/FileId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "FileDownloadIntentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listInventoryBalancesV2": {
    "operationId": "listInventoryBalancesV2",
    "method": "GET",
    "path": "/inventory/balances",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[skuId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryBalanceSkuFilter"
      },
      {
        "name": "filter[locationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryBalanceLocationFilter"
      },
      {
        "name": "filter[belowThreshold]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "boolean"
        },
        "$ref": "#/components/parameters/InventoryBalanceBelowThresholdFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryBalanceSortV2"
        },
        "$ref": "#/components/parameters/InventoryBalanceSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryBalancePageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listInventoryBalancesV2",
      "resource": "INVENTORY_BALANCE",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "skuId",
        "locationId",
        "belowThreshold"
      ],
      "tieBreaker": "id"
    }
  },
  "listInventoryMovementsV2": {
    "operationId": "listInventoryMovementsV2",
    "method": "GET",
    "path": "/inventory/movements",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[skuId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryMovementSkuFilter"
      },
      {
        "name": "filter[locationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryMovementLocationFilter"
      },
      {
        "name": "filter[operationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryMovementOperationFilter"
      },
      {
        "name": "filter[reservationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryMovementReservationFilter"
      },
      {
        "name": "filter[movementType]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryMovementTypeV2"
        },
        "$ref": "#/components/parameters/InventoryMovementTypeFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryMovementSortV2"
        },
        "$ref": "#/components/parameters/InventoryMovementSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryMovementPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listInventoryMovementsV2",
      "resource": "INVENTORY_MOVEMENT",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-occurredAt,-id",
      "filterAllowlist": [
        "skuId",
        "locationId",
        "operationId",
        "reservationId",
        "movementType"
      ],
      "tieBreaker": "id"
    }
  },
  "listInventoryReservationsV2": {
    "operationId": "listInventoryReservationsV2",
    "method": "GET",
    "path": "/inventory/reservations",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryReservationStatusV2"
        },
        "$ref": "#/components/parameters/InventoryReservationStatusFilter"
      },
      {
        "name": "filter[skuId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryReservationSkuFilter"
      },
      {
        "name": "filter[locationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryReservationLocationFilter"
      },
      {
        "name": "filter[orderId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryReservationOrderFilter"
      },
      {
        "name": "filter[paymentId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryReservationPaymentFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryReservationSortV2"
        },
        "$ref": "#/components/parameters/InventoryReservationSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryReservationPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listInventoryReservationsV2",
      "resource": "INVENTORY_RESERVATION",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "status",
        "skuId",
        "locationId",
        "orderId",
        "paymentId"
      ],
      "tieBreaker": "id"
    }
  },
  "getInventoryReservationV2": {
    "operationId": "getInventoryReservationV2",
    "method": "GET",
    "path": "/inventory/reservations/{reservationId}",
    "parameters": [
      {
        "name": "reservationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ReservationId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryReservationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "releaseInventoryReservationV2": {
    "operationId": "releaseInventoryReservationV2",
    "method": "POST",
    "path": "/inventory/reservations/{reservationId}/release",
    "requestSchema": "InventoryReservationReleaseRequestV2",
    "parameters": [
      {
        "name": "reservationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ReservationId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryReservationCommandResultV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "issueInventoryReservationV2": {
    "operationId": "issueInventoryReservationV2",
    "method": "POST",
    "path": "/inventory/reservations/{reservationId}/issue",
    "requestSchema": "InventoryReservationIssueRequestV2",
    "parameters": [
      {
        "name": "reservationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ReservationId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryReservationCommandResultV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listSimpleInventoryObservationsV2": {
    "operationId": "listSimpleInventoryObservationsV2",
    "method": "GET",
    "path": "/inventory/observations",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[skuId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryObservationSkuFilter"
      },
      {
        "name": "filter[availabilityStatus]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/AvailabilityStatusV2"
        },
        "$ref": "#/components/parameters/InventoryObservationStatusFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryObservationSortV2"
        },
        "$ref": "#/components/parameters/InventoryObservationSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SimpleInventoryObservationPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listSimpleInventoryObservationsV2",
      "resource": "INVENTORY_OBSERVATION",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-observedAt,-id",
      "filterAllowlist": [
        "skuId",
        "availabilityStatus"
      ],
      "tieBreaker": "id"
    }
  },
  "createSimpleInventoryObservationV2": {
    "operationId": "createSimpleInventoryObservationV2",
    "method": "POST",
    "path": "/inventory/observations",
    "requestSchema": "InventoryObservationCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "SimpleInventoryObservationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/inventory/observations/{id}"
  },
  "getSimpleInventoryObservationV2": {
    "operationId": "getSimpleInventoryObservationV2",
    "method": "GET",
    "path": "/inventory/observations/{observationId}",
    "parameters": [
      {
        "name": "observationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ObservationId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SimpleInventoryObservationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getInventoryOperationV2": {
    "operationId": "getInventoryOperationV2",
    "method": "GET",
    "path": "/inventory/operations/{operationId}",
    "parameters": [
      {
        "name": "operationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OperationId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "createInitialReceiptV2": {
    "operationId": "createInitialReceiptV2",
    "method": "POST",
    "path": "/inventory/initial-receipts",
    "requestSchema": "InventoryInitialReceiptCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/inventory/operations/{id}"
  },
  "createInventoryReceiptV2": {
    "operationId": "createInventoryReceiptV2",
    "method": "POST",
    "path": "/inventory/receipts",
    "requestSchema": "InventoryReceiptCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/inventory/operations/{id}"
  },
  "createInventoryAdjustmentV2": {
    "operationId": "createInventoryAdjustmentV2",
    "method": "POST",
    "path": "/inventory/adjustments",
    "requestSchema": "InventoryAdjustmentCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/inventory/operations/{id}"
  },
  "reverseInventoryOperationV2": {
    "operationId": "reverseInventoryOperationV2",
    "method": "POST",
    "path": "/inventory/operations/{operationId}/reverse",
    "requestSchema": "InventoryOperationReverseRequestV2",
    "parameters": [
      {
        "name": "operationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OperationId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listPaymentsV2": {
    "operationId": "listPaymentsV2",
    "method": "GET",
    "path": "/payments",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/PaymentStatusV2"
        },
        "$ref": "#/components/parameters/PaymentStatusFilter"
      },
      {
        "name": "filter[paymentType]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/PaymentTypeV2"
        },
        "$ref": "#/components/parameters/PaymentTypeFilter"
      },
      {
        "name": "filter[orderId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentOrderFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/PaymentSortV2"
        },
        "$ref": "#/components/parameters/PaymentSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listPaymentsV2",
      "resource": "PAYMENT",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "status",
        "paymentType",
        "orderId"
      ],
      "tieBreaker": "id"
    }
  },
  "createPaymentV2": {
    "operationId": "createPaymentV2",
    "method": "POST",
    "path": "/payments",
    "requestSchema": "PaymentCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/payments/{id}"
  },
  "getPaymentV2": {
    "operationId": "getPaymentV2",
    "method": "GET",
    "path": "/payments/{paymentId}",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "attachPaymentProofV2": {
    "operationId": "attachPaymentProofV2",
    "method": "POST",
    "path": "/payments/{paymentId}/proofs",
    "requestSchema": "PaymentProofCreateRequestV2",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/payments/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "submitPaymentReviewV2": {
    "operationId": "submitPaymentReviewV2",
    "method": "POST",
    "path": "/payments/{paymentId}/submit-review",
    "requestSchema": "PaymentSubmitReviewRequestV2",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/payments/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "reviewPaymentV2": {
    "operationId": "reviewPaymentV2",
    "method": "POST",
    "path": "/payments/{paymentId}/review",
    "requestSchema": "PaymentReviewRequestV2",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/payments/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "reversePaymentV2": {
    "operationId": "reversePaymentV2",
    "method": "POST",
    "path": "/payments/{paymentId}/reverse",
    "requestSchema": "PaymentReverseRequestV2",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/payments/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listDocumentsV2": {
    "operationId": "listDocumentsV2",
    "method": "GET",
    "path": "/documents",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[documentType]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "QT",
              "PI",
              "SC",
              "CI"
            ]
          }
        },
        "$ref": "#/components/parameters/DocumentTypeFilter"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "DRAFT",
              "REVIEW_PENDING",
              "APPROVED",
              "FINALIZED",
              "ISSUED",
              "VOIDED"
            ]
          }
        },
        "$ref": "#/components/parameters/DocumentStatusFilter"
      },
      {
        "name": "filter[renderStatus]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "NOT_REQUESTED",
              "QUEUED",
              "RENDERING",
              "SUCCEEDED",
              "FAILED"
            ]
          }
        },
        "$ref": "#/components/parameters/DocumentRenderStatusFilter"
      },
      {
        "name": "filter[orderId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentOrderFilter"
      },
      {
        "name": "filter[ownerId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentOwnerFilter"
      },
      {
        "name": "filter[updatedFrom]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DateTime"
        },
        "$ref": "#/components/parameters/DocumentUpdatedFromFilter"
      },
      {
        "name": "filter[updatedTo]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DateTime"
        },
        "$ref": "#/components/parameters/DocumentUpdatedToFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DocumentSortV2"
        },
        "$ref": "#/components/parameters/DocumentSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "DOCUMENTS",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "DocumentTypeFilter",
        "DocumentStatusFilter",
        "DocumentRenderStatusFilter",
        "DocumentOrderFilter",
        "DocumentOwnerFilter",
        "DocumentUpdatedFromFilter",
        "DocumentUpdatedToFilter"
      ],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "listOrderDocumentsV2": {
    "operationId": "listOrderDocumentsV2",
    "method": "GET",
    "path": "/orders/{orderId}/documents",
    "parameters": [
      {
        "name": "orderId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OrderId"
      },
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[documentType]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "QT",
              "PI",
              "SC",
              "CI"
            ]
          }
        },
        "$ref": "#/components/parameters/DocumentTypeFilter"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "DRAFT",
              "REVIEW_PENDING",
              "APPROVED",
              "FINALIZED",
              "ISSUED",
              "VOIDED"
            ]
          }
        },
        "$ref": "#/components/parameters/DocumentStatusFilter"
      },
      {
        "name": "filter[renderStatus]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "NOT_REQUESTED",
              "QUEUED",
              "RENDERING",
              "SUCCEEDED",
              "FAILED"
            ]
          }
        },
        "$ref": "#/components/parameters/DocumentRenderStatusFilter"
      },
      {
        "name": "filter[ownerId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentOwnerFilter"
      },
      {
        "name": "filter[updatedFrom]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DateTime"
        },
        "$ref": "#/components/parameters/DocumentUpdatedFromFilter"
      },
      {
        "name": "filter[updatedTo]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DateTime"
        },
        "$ref": "#/components/parameters/DocumentUpdatedToFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DocumentSortV2"
        },
        "$ref": "#/components/parameters/DocumentSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "DOCUMENTS",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "DocumentTypeFilter",
        "DocumentStatusFilter",
        "DocumentRenderStatusFilter",
        "DocumentOwnerFilter",
        "DocumentUpdatedFromFilter",
        "DocumentUpdatedToFilter"
      ],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "createOrderDocumentV2": {
    "operationId": "createOrderDocumentV2",
    "method": "POST",
    "path": "/orders/{orderId}/documents",
    "requestSchema": "DocumentCreateRequestV2",
    "parameters": [
      {
        "name": "orderId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OrderId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationBinding": {
      "template": "/api/v2/documents/{id}",
      "responseId": "id",
      "bodyBindings": [
        {
          "response": "orderId",
          "request": "orderId",
          "source": "pathParams"
        }
      ]
    }
  },
  "getDocumentV2": {
    "operationId": "getDocumentV2",
    "method": "GET",
    "path": "/documents/{documentId}",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "updateDocumentDraftV2": {
    "operationId": "updateDocumentDraftV2",
    "method": "PATCH",
    "path": "/documents/{documentId}",
    "requestSchema": "DocumentUpdateRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listDocumentVersionsV2": {
    "operationId": "listDocumentVersionsV2",
    "method": "GET",
    "path": "/documents/{documentId}/versions",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "-versionNo,-id",
            "versionNo,id"
          ],
          "default": "-versionNo,-id"
        },
        "$ref": "#/components/parameters/DocumentVersionSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentVersionPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "DOCUMENTS",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "createDocumentVersionV2": {
    "operationId": "createDocumentVersionV2",
    "method": "POST",
    "path": "/documents/{documentId}/versions",
    "requestSchema": "DocumentVersionCreateRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "DocumentVersionV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationBinding": {
      "template": "/api/v2/documents/{documentId}/versions/{id}",
      "responseId": "id",
      "pathParams": {
        "documentId": "documentId"
      },
      "bodyBindings": [
        {
          "response": "documentId",
          "request": "documentId",
          "source": "pathParams"
        }
      ]
    }
  },
  "getDocumentVersionV2": {
    "operationId": "getDocumentVersionV2",
    "method": "GET",
    "path": "/documents/{documentId}/versions/{versionId}",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "versionId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentVersionId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentVersionV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listDocumentActivityV2": {
    "operationId": "listDocumentActivityV2",
    "method": "GET",
    "path": "/documents/{documentId}/activity",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "-occurredAt,-id",
            "occurredAt,id"
          ],
          "default": "-occurredAt,-id"
        },
        "$ref": "#/components/parameters/ActivitySort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "ActivityPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "DOCUMENTS",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "attachDocumentRelationV2": {
    "operationId": "attachDocumentRelationV2",
    "method": "POST",
    "path": "/documents/{documentId}/relations",
    "requestSchema": "DocumentRelationAttachRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "detachDocumentRelationV2": {
    "operationId": "detachDocumentRelationV2",
    "method": "DELETE",
    "path": "/documents/{documentId}/relations/{relationId}",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "relationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RelationId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "submitDocumentV2": {
    "operationId": "submitDocumentV2",
    "method": "POST",
    "path": "/documents/{documentId}/submit",
    "requestSchema": "OptionalNoteRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "approveDocumentV2": {
    "operationId": "approveDocumentV2",
    "method": "POST",
    "path": "/documents/{documentId}/approve",
    "requestSchema": "OptionalNoteRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "rejectDocumentV2": {
    "operationId": "rejectDocumentV2",
    "method": "POST",
    "path": "/documents/{documentId}/reject",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "finalizeDocumentV2": {
    "operationId": "finalizeDocumentV2",
    "method": "POST",
    "path": "/documents/{documentId}/finalize",
    "requestSchema": "OptionalNoteRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "retryDocumentRenderV2": {
    "operationId": "retryDocumentRenderV2",
    "method": "POST",
    "path": "/documents/{documentId}/render/retry",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "issueDocumentV2": {
    "operationId": "issueDocumentV2",
    "method": "POST",
    "path": "/documents/{documentId}/issue",
    "requestSchema": "DocumentIssueRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "voidDocumentV2": {
    "operationId": "voidDocumentV2",
    "method": "POST",
    "path": "/documents/{documentId}/void",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "documentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DocumentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DocumentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listDeliveriesV2": {
    "operationId": "listDeliveriesV2",
    "method": "GET",
    "path": "/deliveries",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "PLANNED",
              "IN_PROGRESS",
              "BLOCKED",
              "COMPLETED",
              "CANCELLED"
            ]
          }
        },
        "$ref": "#/components/parameters/DeliveryStatusFilter"
      },
      {
        "name": "filter[orderId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryOrderFilter"
      },
      {
        "name": "filter[ownerId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryOwnerFilter"
      },
      {
        "name": "filter[groupId]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "format": "uuid"
          }
        },
        "$ref": "#/components/parameters/DeliveryGroupFilter"
      },
      {
        "name": "filter[milestone]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "FOB_COMPLETED",
              "SHIPPED",
              "ARRIVED_PORT",
              "RECEIVED"
            ]
          }
        },
        "$ref": "#/components/parameters/DeliveryMilestoneFilter"
      },
      {
        "name": "filter[exceptionSeverity]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "LOW",
              "MEDIUM",
              "HIGH",
              "CRITICAL"
            ]
          }
        },
        "$ref": "#/components/parameters/DeliveryExceptionFilter"
      },
      {
        "name": "filter[plannedFrom]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DateTime"
        },
        "$ref": "#/components/parameters/DeliveryPlannedFromFilter"
      },
      {
        "name": "filter[plannedTo]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DateTime"
        },
        "$ref": "#/components/parameters/DeliveryPlannedToFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DeliverySortV2"
        },
        "$ref": "#/components/parameters/DeliverySort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "DELIVERIES",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "DeliveryStatusFilter",
        "DeliveryOrderFilter",
        "DeliveryOwnerFilter",
        "DeliveryGroupFilter",
        "DeliveryMilestoneFilter",
        "DeliveryExceptionFilter",
        "DeliveryPlannedFromFilter",
        "DeliveryPlannedToFilter"
      ],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "getOrderDeliveryV2": {
    "operationId": "getOrderDeliveryV2",
    "method": "GET",
    "path": "/orders/{orderId}/delivery",
    "parameters": [
      {
        "name": "orderId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OrderId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "createOrderDeliveryV2": {
    "operationId": "createOrderDeliveryV2",
    "method": "POST",
    "path": "/orders/{orderId}/delivery",
    "requestSchema": "DeliveryCreateRequestV2",
    "parameters": [
      {
        "name": "orderId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OrderId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationBinding": {
      "template": "/api/v2/deliveries/{id}",
      "responseId": "id",
      "bodyBindings": [
        {
          "response": "order.id",
          "request": "orderId",
          "source": "pathParams",
          "allowRedacted": true
        }
      ]
    }
  },
  "getDeliveryV2": {
    "operationId": "getDeliveryV2",
    "method": "GET",
    "path": "/deliveries/{deliveryId}",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "updateDeliveryV2": {
    "operationId": "updateDeliveryV2",
    "method": "PATCH",
    "path": "/deliveries/{deliveryId}",
    "requestSchema": "DeliveryUpdateRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listDeliveryActivityV2": {
    "operationId": "listDeliveryActivityV2",
    "method": "GET",
    "path": "/deliveries/{deliveryId}/activity",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "-occurredAt,-id",
            "occurredAt,id"
          ],
          "default": "-occurredAt,-id"
        },
        "$ref": "#/components/parameters/ActivitySort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "ActivityPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "DELIVERIES",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "reassignDeliveryV2": {
    "operationId": "reassignDeliveryV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/reassign",
    "requestSchema": "ReassignRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "startDeliveryV2": {
    "operationId": "startDeliveryV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/start",
    "requestSchema": "OptionalNoteRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "completeDeliveryMilestoneV2": {
    "operationId": "completeDeliveryMilestoneV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/milestones/{milestoneCode}/complete",
    "requestSchema": "DeliveryMilestoneCompleteRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "milestoneCode",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/DeliveryMilestoneCodeV2"
        },
        "$ref": "#/components/parameters/MilestoneCode"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "skipDeliveryMilestoneV2": {
    "operationId": "skipDeliveryMilestoneV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/milestones/{milestoneCode}/skip",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "milestoneCode",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/DeliveryMilestoneCodeV2"
        },
        "$ref": "#/components/parameters/MilestoneCode"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "reportDeliveryExceptionV2": {
    "operationId": "reportDeliveryExceptionV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/exceptions",
    "requestSchema": "DeliveryExceptionCreateRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "resolveDeliveryExceptionV2": {
    "operationId": "resolveDeliveryExceptionV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/exceptions/{exceptionId}/resolve",
    "requestSchema": "DeliveryExceptionResolveRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "exceptionId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ExceptionId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "correctDeliveryV2": {
    "operationId": "correctDeliveryV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/correct",
    "requestSchema": "DeliveryCorrectionRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "reopenDeliveryV2": {
    "operationId": "reopenDeliveryV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/reopen",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "cancelDeliveryV2": {
    "operationId": "cancelDeliveryV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/cancel",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "attachDeliveryEvidenceV2": {
    "operationId": "attachDeliveryEvidenceV2",
    "method": "POST",
    "path": "/deliveries/{deliveryId}/evidence",
    "requestSchema": "DeliveryEvidenceAttachRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "detachDeliveryEvidenceV2": {
    "operationId": "detachDeliveryEvidenceV2",
    "method": "DELETE",
    "path": "/deliveries/{deliveryId}/evidence/{evidenceId}",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "deliveryId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DeliveryId"
      },
      {
        "name": "evidenceId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/EvidenceId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "DeliveryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listTasksV2": {
    "operationId": "listTasksV2",
    "method": "GET",
    "path": "/tasks",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[origin]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "MANUAL",
              "SYSTEM"
            ]
          }
        },
        "$ref": "#/components/parameters/TaskOriginFilter"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "TODO",
              "IN_PROGRESS",
              "COMPLETED",
              "CANCELLED"
            ]
          }
        },
        "$ref": "#/components/parameters/TaskStatusFilter"
      },
      {
        "name": "filter[priority]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "LOW",
              "MEDIUM",
              "HIGH",
              "URGENT"
            ]
          }
        },
        "$ref": "#/components/parameters/TaskPriorityFilter"
      },
      {
        "name": "filter[taskType]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 64,
            "pattern": "^[A-Z][A-Z0-9_]*$"
          }
        },
        "$ref": "#/components/parameters/TaskTypeFilter"
      },
      {
        "name": "filter[assigneeId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskAssigneeFilter"
      },
      {
        "name": "filter[groupId]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "format": "uuid"
          }
        },
        "$ref": "#/components/parameters/TaskGroupFilter"
      },
      {
        "name": "filter[sourceType]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "DOCUMENT",
              "DELIVERY",
              "ORDER",
              "INVENTORY",
              "PAYMENT",
              "CUSTOMER",
              "SYSTEM"
            ]
          }
        },
        "$ref": "#/components/parameters/TaskSourceTypeFilter"
      },
      {
        "name": "filter[sourceId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskSourceIdFilter"
      },
      {
        "name": "filter[dueBucket]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "OVERDUE",
              "TODAY",
              "UPCOMING",
              "NO_DUE"
            ]
          }
        },
        "$ref": "#/components/parameters/TaskDueBucketFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/TaskSortV2"
        },
        "$ref": "#/components/parameters/TaskSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "TASKS",
      "defaultSort": "dueAt,id",
      "filterAllowlist": [
        "TaskOriginFilter",
        "TaskStatusFilter",
        "TaskPriorityFilter",
        "TaskTypeFilter",
        "TaskAssigneeFilter",
        "TaskGroupFilter",
        "TaskSourceTypeFilter",
        "TaskSourceIdFilter",
        "TaskDueBucketFilter"
      ],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "createTaskV2": {
    "operationId": "createTaskV2",
    "method": "POST",
    "path": "/tasks",
    "requestSchema": "TaskCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationBinding": {
      "template": "/api/v2/tasks/{id}",
      "responseId": "id"
    }
  },
  "getTaskV2": {
    "operationId": "getTaskV2",
    "method": "GET",
    "path": "/tasks/{taskId}",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "updateTaskV2": {
    "operationId": "updateTaskV2",
    "method": "PATCH",
    "path": "/tasks/{taskId}",
    "requestSchema": "TaskUpdateRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listTaskActivityV2": {
    "operationId": "listTaskActivityV2",
    "method": "GET",
    "path": "/tasks/{taskId}/activity",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "-occurredAt,-id",
            "occurredAt,id"
          ],
          "default": "-occurredAt,-id"
        },
        "$ref": "#/components/parameters/ActivitySort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "ActivityPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "TASKS",
      "defaultSort": "-occurredAt,-id",
      "filterAllowlist": [],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "listTaskCommentsV2": {
    "operationId": "listTaskCommentsV2",
    "method": "GET",
    "path": "/tasks/{taskId}/comments",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "-createdAt,-id",
            "createdAt,id"
          ],
          "default": "-createdAt,-id"
        },
        "$ref": "#/components/parameters/CommentSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskCommentPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "TASKS",
      "defaultSort": "-createdAt,-id",
      "filterAllowlist": [],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "createTaskCommentV2": {
    "operationId": "createTaskCommentV2",
    "method": "POST",
    "path": "/tasks/{taskId}/comments",
    "requestSchema": "TaskCommentCreateRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "TaskCommentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationBinding": {
      "template": "/api/v2/tasks/{taskId}/comments/{id}",
      "responseId": "id",
      "pathParams": {
        "taskId": "taskId"
      },
      "bodyBindings": [
        {
          "response": "taskId",
          "request": "taskId",
          "source": "pathParams"
        }
      ]
    }
  },
  "startTaskV2": {
    "operationId": "startTaskV2",
    "method": "POST",
    "path": "/tasks/{taskId}/start",
    "requestSchema": "OptionalNoteRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "completeTaskV2": {
    "operationId": "completeTaskV2",
    "method": "POST",
    "path": "/tasks/{taskId}/complete",
    "requestSchema": "TaskCompleteRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "cancelTaskV2": {
    "operationId": "cancelTaskV2",
    "method": "POST",
    "path": "/tasks/{taskId}/cancel",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "reopenTaskV2": {
    "operationId": "reopenTaskV2",
    "method": "POST",
    "path": "/tasks/{taskId}/reopen",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "reassignTaskV2": {
    "operationId": "reassignTaskV2",
    "method": "POST",
    "path": "/tasks/{taskId}/reassign",
    "requestSchema": "ReassignRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "addTaskDependencyV2": {
    "operationId": "addTaskDependencyV2",
    "method": "POST",
    "path": "/tasks/{taskId}/dependencies",
    "requestSchema": "TaskDependencyAddRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "removeTaskDependencyV2": {
    "operationId": "removeTaskDependencyV2",
    "method": "DELETE",
    "path": "/tasks/{taskId}/dependencies/{dependsOnTaskId}",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "dependsOnTaskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/DependsOnTaskId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "detachTaskCommentAttachmentV2": {
    "operationId": "detachTaskCommentAttachmentV2",
    "method": "DELETE",
    "path": "/tasks/{taskId}/comments/{commentId}/attachments/{fileId}",
    "requestSchema": "ReasonRequestV2",
    "parameters": [
      {
        "name": "taskId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/TaskId"
      },
      {
        "name": "commentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/CommentId"
      },
      {
        "name": "fileId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/FileId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "TaskCommentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "412": {
        "schema": "Problem412Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "422": {
        "schema": "Problem422Joyho40V2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "getWorkbenchSummaryV2": {
    "operationId": "getWorkbenchSummaryV2",
    "method": "GET",
    "path": "/workbench/summary",
    "parameters": [
      {
        "name": "asOf",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/DateTime"
        },
        "description": "Defaults once on the server to the request-start instant.",
        "$ref": "#/components/parameters/WorkbenchAsOf"
      },
      {
        "name": "timeZone",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64,
          "pattern": "^[A-Za-z_]+(?:/[A-Za-z0-9_+\\-]+)+$"
        },
        "description": "Defaults to the current organization IANA time zone and rejects unknown zones.",
        "$ref": "#/components/parameters/WorkbenchTimeZone"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "WorkbenchSummaryV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getCurrentOrganizationTreeV2": {
    "operationId": "getCurrentOrganizationTreeV2",
    "method": "GET",
    "path": "/organizations/current/tree",
    "parameters": [
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "OrganizationTreeV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listOrganizationUsersV2": {
    "operationId": "listOrganizationUsersV2",
    "method": "GET",
    "path": "/organizations/{organizationId}/users",
    "parameters": [
      {
        "name": "organizationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OrganizationId"
      },
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "enum": [
              "ACTIVE",
              "DISABLED",
              "INVITED"
            ]
          }
        },
        "$ref": "#/components/parameters/UserStatusFilter"
      },
      {
        "name": "filter[roleId]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "format": "uuid"
          }
        },
        "$ref": "#/components/parameters/UserRoleFilter"
      },
      {
        "name": "filter[groupId]",
        "in": "query",
        "required": false,
        "style": "form",
        "explode": true,
        "schema": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "string",
            "format": "uuid"
          }
        },
        "$ref": "#/components/parameters/UserGroupFilter"
      },
      {
        "name": "filter[search]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 100,
          "pattern": ".*\\S.*"
        },
        "$ref": "#/components/parameters/UserSearchFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/IdentityUserSortV2"
        },
        "$ref": "#/components/parameters/UserSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "IdentityUserPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "IDENTITY",
      "defaultSort": "displayName,id",
      "filterAllowlist": [
        "UserStatusFilter",
        "UserRoleFilter",
        "UserGroupFilter",
        "UserSearchFilter"
      ],
      "arrayEncoding": "REPEATED_PARAMETER",
      "timeRange": "UTC_INCLUSIVE_FROM_EXCLUSIVE_TO",
      "tieBreaker": "id"
    }
  },
  "getGrantableAccessCatalogV2": {
    "operationId": "getGrantableAccessCatalogV2",
    "method": "GET",
    "path": "/organizations/{organizationId}/grantable-access",
    "parameters": [
      {
        "name": "organizationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OrganizationId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "GrantableAccessCatalogV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  }
} as const;
export type OperationId = keyof typeof operations;
export type GetCommandStatusV2Headers = { "Idempotency-Key": string; "X-Command-Operation": components['schemas']["CommandOperationIdV2"]; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListProductsV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateProductV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetProductV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type UpdateProductV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListSkusV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateSkuV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetSkuV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type UpdateSkuV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListOrdersV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateOrderV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetOrderV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type UpdateOrderV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type TransitionOrderV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetFileStatusV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateFileDownloadIntentV2Headers = { "X-CSRF-Token": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListInventoryBalancesV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListInventoryMovementsV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListInventoryReservationsV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetInventoryReservationV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type ReleaseInventoryReservationV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID": components['schemas']["Uuid"] };
export type IssueInventoryReservationV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID": components['schemas']["Uuid"] };
export type ListSimpleInventoryObservationsV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateSimpleInventoryObservationV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID": components['schemas']["Uuid"] };
export type GetSimpleInventoryObservationV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetInventoryOperationV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateInitialReceiptV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID": components['schemas']["Uuid"] };
export type CreateInventoryReceiptV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID": components['schemas']["Uuid"] };
export type CreateInventoryAdjustmentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID": components['schemas']["Uuid"] };
export type ReverseInventoryOperationV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID": components['schemas']["Uuid"] };
export type ListPaymentsV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreatePaymentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID": components['schemas']["Uuid"] };
export type GetPaymentV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type AttachPaymentProofV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID": components['schemas']["Uuid"] };
export type SubmitPaymentReviewV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID": components['schemas']["Uuid"] };
export type ReviewPaymentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID": components['schemas']["Uuid"] };
export type ReversePaymentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID": components['schemas']["Uuid"] };
export type ListDocumentsV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListOrderDocumentsV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateOrderDocumentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetDocumentV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type UpdateDocumentDraftV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListDocumentVersionsV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateDocumentVersionV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetDocumentVersionV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListDocumentActivityV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type AttachDocumentRelationV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type DetachDocumentRelationV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type SubmitDocumentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ApproveDocumentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type RejectDocumentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type FinalizeDocumentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type RetryDocumentRenderV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type IssueDocumentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type VoidDocumentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListDeliveriesV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetOrderDeliveryV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateOrderDeliveryV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetDeliveryV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type UpdateDeliveryV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListDeliveryActivityV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type ReassignDeliveryV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type StartDeliveryV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type CompleteDeliveryMilestoneV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type SkipDeliveryMilestoneV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ReportDeliveryExceptionV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ResolveDeliveryExceptionV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type CorrectDeliveryV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ReopenDeliveryV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type CancelDeliveryV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type AttachDeliveryEvidenceV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type DetachDeliveryEvidenceV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListTasksV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateTaskV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetTaskV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type UpdateTaskV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListTaskActivityV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListTaskCommentsV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type CreateTaskCommentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type StartTaskV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type CompleteTaskV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type CancelTaskV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ReopenTaskV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type ReassignTaskV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type AddTaskDependencyV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type RemoveTaskDependencyV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type DetachTaskCommentAttachmentV2Headers = { "X-CSRF-Token": string; "Idempotency-Key": string; "If-Match": string; "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetWorkbenchSummaryV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetCurrentOrganizationTreeV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type ListOrganizationUsersV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type GetGrantableAccessCatalogV2Headers = { "X-Request-ID"?: components['schemas']["Uuid"] };
export type OperationInputMap = {
  "getCsrfTokenV2": Record<never, never>;
  "getCurrentSessionV2": Record<never, never>;
  "getCommandStatusV2": { headers: GetCommandStatusV2Headers };
  "listProductsV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[status]"?: "ACTIVE" | "INACTIVE"; "sort"?: components['schemas']["ProductSortV2"] }; headers: ListProductsV2Headers };
  "createProductV2": { headers: CreateProductV2Headers; body: components['schemas']["ProductCreateRequestV2"] };
  "getProductV2": { pathParams: { "id": components['schemas']["Uuid"] }; headers: GetProductV2Headers };
  "updateProductV2": { pathParams: { "id": components['schemas']["Uuid"] }; headers: UpdateProductV2Headers; body: components['schemas']["ProductUpdateRequestV2"] };
  "listSkusV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[status]"?: "ACTIVE" | "INACTIVE"; "sort"?: components['schemas']["SkuSortV2"] }; headers: ListSkusV2Headers };
  "createSkuV2": { headers: CreateSkuV2Headers; body: components['schemas']["SkuCreateRequestV2"] };
  "getSkuV2": { pathParams: { "id": components['schemas']["Uuid"] }; headers: GetSkuV2Headers };
  "updateSkuV2": { pathParams: { "id": components['schemas']["Uuid"] }; headers: UpdateSkuV2Headers; body: components['schemas']["SkuUpdateRequestV2"] };
  "listOrdersV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[status]"?: "DRAFT" | "CONFIRMED" | "FULFILLED" | "CANCELLED"; "sort"?: components['schemas']["OrderSortV2"] }; headers: ListOrdersV2Headers };
  "createOrderV2": { headers: CreateOrderV2Headers; body: components['schemas']["OrderCreateRequestV2"] };
  "getOrderV2": { pathParams: { "id": components['schemas']["Uuid"] }; headers: GetOrderV2Headers };
  "updateOrderV2": { pathParams: { "id": components['schemas']["Uuid"] }; headers: UpdateOrderV2Headers; body: components['schemas']["OrderUpdateRequestV2"] };
  "transitionOrderV2": { pathParams: { "id": components['schemas']["Uuid"] }; headers: TransitionOrderV2Headers; body: components['schemas']["OrderTransitionRequestV2"] };
  "getFileStatusV2": { pathParams: { "fileId": components['schemas']["Uuid"] }; headers: GetFileStatusV2Headers };
  "createFileDownloadIntentV2": { pathParams: { "fileId": components['schemas']["Uuid"] }; headers: CreateFileDownloadIntentV2Headers };
  "listInventoryBalancesV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[skuId]"?: components['schemas']["Uuid"]; "filter[locationId]"?: components['schemas']["Uuid"]; "filter[belowThreshold]"?: boolean; "sort"?: components['schemas']["InventoryBalanceSortV2"] }; headers: ListInventoryBalancesV2Headers };
  "listInventoryMovementsV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[skuId]"?: components['schemas']["Uuid"]; "filter[locationId]"?: components['schemas']["Uuid"]; "filter[operationId]"?: components['schemas']["Uuid"]; "filter[reservationId]"?: components['schemas']["Uuid"]; "filter[movementType]"?: components['schemas']["InventoryMovementTypeV2"]; "sort"?: components['schemas']["InventoryMovementSortV2"] }; headers: ListInventoryMovementsV2Headers };
  "listInventoryReservationsV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[status]"?: components['schemas']["InventoryReservationStatusV2"]; "filter[skuId]"?: components['schemas']["Uuid"]; "filter[locationId]"?: components['schemas']["Uuid"]; "filter[orderId]"?: components['schemas']["Uuid"]; "filter[paymentId]"?: components['schemas']["Uuid"]; "sort"?: components['schemas']["InventoryReservationSortV2"] }; headers: ListInventoryReservationsV2Headers };
  "getInventoryReservationV2": { pathParams: { "reservationId": components['schemas']["Uuid"] }; headers: GetInventoryReservationV2Headers };
  "releaseInventoryReservationV2": { pathParams: { "reservationId": components['schemas']["Uuid"] }; headers: ReleaseInventoryReservationV2Headers; body: components['schemas']["InventoryReservationReleaseRequestV2"] };
  "issueInventoryReservationV2": { pathParams: { "reservationId": components['schemas']["Uuid"] }; headers: IssueInventoryReservationV2Headers; body: components['schemas']["InventoryReservationIssueRequestV2"] };
  "listSimpleInventoryObservationsV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[skuId]"?: components['schemas']["Uuid"]; "filter[availabilityStatus]"?: components['schemas']["AvailabilityStatusV2"]; "sort"?: components['schemas']["InventoryObservationSortV2"] }; headers: ListSimpleInventoryObservationsV2Headers };
  "createSimpleInventoryObservationV2": { headers: CreateSimpleInventoryObservationV2Headers; body: components['schemas']["InventoryObservationCreateRequestV2"] };
  "getSimpleInventoryObservationV2": { pathParams: { "observationId": components['schemas']["Uuid"] }; headers: GetSimpleInventoryObservationV2Headers };
  "getInventoryOperationV2": { pathParams: { "operationId": components['schemas']["Uuid"] }; headers: GetInventoryOperationV2Headers };
  "createInitialReceiptV2": { headers: CreateInitialReceiptV2Headers; body: components['schemas']["InventoryInitialReceiptCreateRequestV2"] };
  "createInventoryReceiptV2": { headers: CreateInventoryReceiptV2Headers; body: components['schemas']["InventoryReceiptCreateRequestV2"] };
  "createInventoryAdjustmentV2": { headers: CreateInventoryAdjustmentV2Headers; body: components['schemas']["InventoryAdjustmentCreateRequestV2"] };
  "reverseInventoryOperationV2": { pathParams: { "operationId": components['schemas']["Uuid"] }; headers: ReverseInventoryOperationV2Headers; body: components['schemas']["InventoryOperationReverseRequestV2"] };
  "listPaymentsV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[status]"?: components['schemas']["PaymentStatusV2"]; "filter[paymentType]"?: components['schemas']["PaymentTypeV2"]; "filter[orderId]"?: components['schemas']["Uuid"]; "sort"?: components['schemas']["PaymentSortV2"] }; headers: ListPaymentsV2Headers };
  "createPaymentV2": { headers: CreatePaymentV2Headers; body: components['schemas']["PaymentCreateRequestV2"] };
  "getPaymentV2": { pathParams: { "paymentId": components['schemas']["Uuid"] }; headers: GetPaymentV2Headers };
  "attachPaymentProofV2": { pathParams: { "paymentId": components['schemas']["Uuid"] }; headers: AttachPaymentProofV2Headers; body: components['schemas']["PaymentProofCreateRequestV2"] };
  "submitPaymentReviewV2": { pathParams: { "paymentId": components['schemas']["Uuid"] }; headers: SubmitPaymentReviewV2Headers; body: components['schemas']["PaymentSubmitReviewRequestV2"] };
  "reviewPaymentV2": { pathParams: { "paymentId": components['schemas']["Uuid"] }; headers: ReviewPaymentV2Headers; body: components['schemas']["PaymentReviewRequestV2"] };
  "reversePaymentV2": { pathParams: { "paymentId": components['schemas']["Uuid"] }; headers: ReversePaymentV2Headers; body: components['schemas']["PaymentReverseRequestV2"] };
  "listDocumentsV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[documentType]"?: ReadonlyArray<"QT" | "PI" | "SC" | "CI">; "filter[status]"?: ReadonlyArray<"DRAFT" | "REVIEW_PENDING" | "APPROVED" | "FINALIZED" | "ISSUED" | "VOIDED">; "filter[renderStatus]"?: ReadonlyArray<"NOT_REQUESTED" | "QUEUED" | "RENDERING" | "SUCCEEDED" | "FAILED">; "filter[orderId]"?: components['schemas']["Uuid"]; "filter[ownerId]"?: components['schemas']["Uuid"]; "filter[updatedFrom]"?: components['schemas']["DateTime"]; "filter[updatedTo]"?: components['schemas']["DateTime"]; "sort"?: components['schemas']["DocumentSortV2"] }; headers: ListDocumentsV2Headers };
  "listOrderDocumentsV2": { pathParams: { "orderId": components['schemas']["Uuid"] }; query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[documentType]"?: ReadonlyArray<"QT" | "PI" | "SC" | "CI">; "filter[status]"?: ReadonlyArray<"DRAFT" | "REVIEW_PENDING" | "APPROVED" | "FINALIZED" | "ISSUED" | "VOIDED">; "filter[renderStatus]"?: ReadonlyArray<"NOT_REQUESTED" | "QUEUED" | "RENDERING" | "SUCCEEDED" | "FAILED">; "filter[ownerId]"?: components['schemas']["Uuid"]; "filter[updatedFrom]"?: components['schemas']["DateTime"]; "filter[updatedTo]"?: components['schemas']["DateTime"]; "sort"?: components['schemas']["DocumentSortV2"] }; headers: ListOrderDocumentsV2Headers };
  "createOrderDocumentV2": { pathParams: { "orderId": components['schemas']["Uuid"] }; headers: CreateOrderDocumentV2Headers; body: components['schemas']["DocumentCreateRequestV2"] };
  "getDocumentV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: GetDocumentV2Headers };
  "updateDocumentDraftV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: UpdateDocumentDraftV2Headers; body: components['schemas']["DocumentUpdateRequestV2"] };
  "listDocumentVersionsV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "sort"?: "-versionNo,-id" | "versionNo,id" }; headers: ListDocumentVersionsV2Headers };
  "createDocumentVersionV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: CreateDocumentVersionV2Headers; body: components['schemas']["DocumentVersionCreateRequestV2"] };
  "getDocumentVersionV2": { pathParams: { "documentId": components['schemas']["Uuid"]; "versionId": components['schemas']["Uuid"] }; headers: GetDocumentVersionV2Headers };
  "listDocumentActivityV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "sort"?: "-occurredAt,-id" | "occurredAt,id" }; headers: ListDocumentActivityV2Headers };
  "attachDocumentRelationV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: AttachDocumentRelationV2Headers; body: components['schemas']["DocumentRelationAttachRequestV2"] };
  "detachDocumentRelationV2": { pathParams: { "documentId": components['schemas']["Uuid"]; "relationId": components['schemas']["Uuid"] }; headers: DetachDocumentRelationV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "submitDocumentV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: SubmitDocumentV2Headers; body: components['schemas']["OptionalNoteRequestV2"] };
  "approveDocumentV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: ApproveDocumentV2Headers; body: components['schemas']["OptionalNoteRequestV2"] };
  "rejectDocumentV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: RejectDocumentV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "finalizeDocumentV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: FinalizeDocumentV2Headers; body: components['schemas']["OptionalNoteRequestV2"] };
  "retryDocumentRenderV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: RetryDocumentRenderV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "issueDocumentV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: IssueDocumentV2Headers; body: components['schemas']["DocumentIssueRequestV2"] };
  "voidDocumentV2": { pathParams: { "documentId": components['schemas']["Uuid"] }; headers: VoidDocumentV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "listDeliveriesV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[status]"?: ReadonlyArray<"PLANNED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED" | "CANCELLED">; "filter[orderId]"?: components['schemas']["Uuid"]; "filter[ownerId]"?: components['schemas']["Uuid"]; "filter[groupId]"?: ReadonlyArray<string>; "filter[milestone]"?: ReadonlyArray<"FOB_COMPLETED" | "SHIPPED" | "ARRIVED_PORT" | "RECEIVED">; "filter[exceptionSeverity]"?: ReadonlyArray<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL">; "filter[plannedFrom]"?: components['schemas']["DateTime"]; "filter[plannedTo]"?: components['schemas']["DateTime"]; "sort"?: components['schemas']["DeliverySortV2"] }; headers: ListDeliveriesV2Headers };
  "getOrderDeliveryV2": { pathParams: { "orderId": components['schemas']["Uuid"] }; headers: GetOrderDeliveryV2Headers };
  "createOrderDeliveryV2": { pathParams: { "orderId": components['schemas']["Uuid"] }; headers: CreateOrderDeliveryV2Headers; body: components['schemas']["DeliveryCreateRequestV2"] };
  "getDeliveryV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; headers: GetDeliveryV2Headers };
  "updateDeliveryV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; headers: UpdateDeliveryV2Headers; body: components['schemas']["DeliveryUpdateRequestV2"] };
  "listDeliveryActivityV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "sort"?: "-occurredAt,-id" | "occurredAt,id" }; headers: ListDeliveryActivityV2Headers };
  "reassignDeliveryV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; headers: ReassignDeliveryV2Headers; body: components['schemas']["ReassignRequestV2"] };
  "startDeliveryV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; headers: StartDeliveryV2Headers; body: components['schemas']["OptionalNoteRequestV2"] };
  "completeDeliveryMilestoneV2": { pathParams: { "deliveryId": components['schemas']["Uuid"]; "milestoneCode": components['schemas']["DeliveryMilestoneCodeV2"] }; headers: CompleteDeliveryMilestoneV2Headers; body: components['schemas']["DeliveryMilestoneCompleteRequestV2"] };
  "skipDeliveryMilestoneV2": { pathParams: { "deliveryId": components['schemas']["Uuid"]; "milestoneCode": components['schemas']["DeliveryMilestoneCodeV2"] }; headers: SkipDeliveryMilestoneV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "reportDeliveryExceptionV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; headers: ReportDeliveryExceptionV2Headers; body: components['schemas']["DeliveryExceptionCreateRequestV2"] };
  "resolveDeliveryExceptionV2": { pathParams: { "deliveryId": components['schemas']["Uuid"]; "exceptionId": components['schemas']["Uuid"] }; headers: ResolveDeliveryExceptionV2Headers; body: components['schemas']["DeliveryExceptionResolveRequestV2"] };
  "correctDeliveryV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; headers: CorrectDeliveryV2Headers; body: components['schemas']["DeliveryCorrectionRequestV2"] };
  "reopenDeliveryV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; headers: ReopenDeliveryV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "cancelDeliveryV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; headers: CancelDeliveryV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "attachDeliveryEvidenceV2": { pathParams: { "deliveryId": components['schemas']["Uuid"] }; headers: AttachDeliveryEvidenceV2Headers; body: components['schemas']["DeliveryEvidenceAttachRequestV2"] };
  "detachDeliveryEvidenceV2": { pathParams: { "deliveryId": components['schemas']["Uuid"]; "evidenceId": components['schemas']["Uuid"] }; headers: DetachDeliveryEvidenceV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "listTasksV2": { query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[origin]"?: ReadonlyArray<"MANUAL" | "SYSTEM">; "filter[status]"?: ReadonlyArray<"TODO" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED">; "filter[priority]"?: ReadonlyArray<"LOW" | "MEDIUM" | "HIGH" | "URGENT">; "filter[taskType]"?: ReadonlyArray<string>; "filter[assigneeId]"?: components['schemas']["Uuid"]; "filter[groupId]"?: ReadonlyArray<string>; "filter[sourceType]"?: ReadonlyArray<"DOCUMENT" | "DELIVERY" | "ORDER" | "INVENTORY" | "PAYMENT" | "CUSTOMER" | "SYSTEM">; "filter[sourceId]"?: components['schemas']["Uuid"]; "filter[dueBucket]"?: ReadonlyArray<"OVERDUE" | "TODAY" | "UPCOMING" | "NO_DUE">; "sort"?: components['schemas']["TaskSortV2"] }; headers: ListTasksV2Headers };
  "createTaskV2": { headers: CreateTaskV2Headers; body: components['schemas']["TaskCreateRequestV2"] };
  "getTaskV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; headers: GetTaskV2Headers };
  "updateTaskV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; headers: UpdateTaskV2Headers; body: components['schemas']["TaskUpdateRequestV2"] };
  "listTaskActivityV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "sort"?: "-occurredAt,-id" | "occurredAt,id" }; headers: ListTaskActivityV2Headers };
  "listTaskCommentsV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "sort"?: "-createdAt,-id" | "createdAt,id" }; headers: ListTaskCommentsV2Headers };
  "createTaskCommentV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; headers: CreateTaskCommentV2Headers; body: components['schemas']["TaskCommentCreateRequestV2"] };
  "startTaskV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; headers: StartTaskV2Headers; body: components['schemas']["OptionalNoteRequestV2"] };
  "completeTaskV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; headers: CompleteTaskV2Headers; body: components['schemas']["TaskCompleteRequestV2"] };
  "cancelTaskV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; headers: CancelTaskV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "reopenTaskV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; headers: ReopenTaskV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "reassignTaskV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; headers: ReassignTaskV2Headers; body: components['schemas']["ReassignRequestV2"] };
  "addTaskDependencyV2": { pathParams: { "taskId": components['schemas']["Uuid"] }; headers: AddTaskDependencyV2Headers; body: components['schemas']["TaskDependencyAddRequestV2"] };
  "removeTaskDependencyV2": { pathParams: { "taskId": components['schemas']["Uuid"]; "dependsOnTaskId": components['schemas']["Uuid"] }; headers: RemoveTaskDependencyV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "detachTaskCommentAttachmentV2": { pathParams: { "taskId": components['schemas']["Uuid"]; "commentId": components['schemas']["Uuid"]; "fileId": components['schemas']["Uuid"] }; headers: DetachTaskCommentAttachmentV2Headers; body: components['schemas']["ReasonRequestV2"] };
  "getWorkbenchSummaryV2": { query?: { "asOf"?: components['schemas']["DateTime"]; "timeZone"?: string }; headers: GetWorkbenchSummaryV2Headers };
  "getCurrentOrganizationTreeV2": { headers: GetCurrentOrganizationTreeV2Headers };
  "listOrganizationUsersV2": { pathParams: { "organizationId": components['schemas']["Uuid"] }; query?: { "page[after]"?: components['schemas']["CursorV2"]; "page[size]"?: number; "filter[status]"?: ReadonlyArray<"ACTIVE" | "DISABLED" | "INVITED">; "filter[roleId]"?: ReadonlyArray<string>; "filter[groupId]"?: ReadonlyArray<string>; "filter[search]"?: string; "sort"?: components['schemas']["IdentityUserSortV2"] }; headers: ListOrganizationUsersV2Headers };
  "getGrantableAccessCatalogV2": { pathParams: { "organizationId": components['schemas']["Uuid"] }; headers: GetGrantableAccessCatalogV2Headers };
};
export type OperationResponseMap = {
  "getCsrfTokenV2": ContractResponse<components['schemas']["CsrfToken"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "getCurrentSessionV2": ContractResponse<components['schemas']["Session"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "getCommandStatusV2": ContractResponse<components['schemas']["CommandStatus"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Content-Location": "/api/v2/commands/status"; "Cache-Control": "no-store"; "Retry-After"?: string }>;
  "listProductsV2": ContractResponse<components['schemas']["ProductPage"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createProductV2": ContractResponse<components['schemas']["ProductV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Location": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getProductV2": ContractResponse<components['schemas']["ProductV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store" }>;
  "updateProductV2": ContractResponse<components['schemas']["ProductV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listSkusV2": ContractResponse<components['schemas']["SkuPage"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createSkuV2": ContractResponse<components['schemas']["SkuV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Location": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getSkuV2": ContractResponse<components['schemas']["SkuV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store" }>;
  "updateSkuV2": ContractResponse<components['schemas']["SkuV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listOrdersV2": ContractResponse<components['schemas']["OrderPage"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createOrderV2": ContractResponse<components['schemas']["OrderV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Location": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getOrderV2": ContractResponse<components['schemas']["OrderV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store" }>;
  "updateOrderV2": ContractResponse<components['schemas']["OrderV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "transitionOrderV2": ContractResponse<components['schemas']["OrderV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getFileStatusV2": ContractResponse<components['schemas']["FileStatusV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createFileDownloadIntentV2": ContractResponse<components['schemas']["FileDownloadIntentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "listInventoryBalancesV2": ContractResponse<components['schemas']["InventoryBalancePageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "listInventoryMovementsV2": ContractResponse<components['schemas']["InventoryMovementPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "listInventoryReservationsV2": ContractResponse<components['schemas']["InventoryReservationPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "getInventoryReservationV2": ContractResponse<components['schemas']["InventoryReservationV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store" }>;
  "releaseInventoryReservationV2": ContractResponse<components['schemas']["InventoryReservationCommandResultV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "issueInventoryReservationV2": ContractResponse<components['schemas']["InventoryReservationCommandResultV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listSimpleInventoryObservationsV2": ContractResponse<components['schemas']["SimpleInventoryObservationPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createSimpleInventoryObservationV2": ContractResponse<components['schemas']["SimpleInventoryObservationV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Location": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getSimpleInventoryObservationV2": ContractResponse<components['schemas']["SimpleInventoryObservationV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store" }>;
  "getInventoryOperationV2": ContractResponse<components['schemas']["InventoryOperationV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store" }>;
  "createInitialReceiptV2": ContractResponse<components['schemas']["InventoryOperationV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Location": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "createInventoryReceiptV2": ContractResponse<components['schemas']["InventoryOperationV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Location": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "createInventoryAdjustmentV2": ContractResponse<components['schemas']["InventoryOperationV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Location": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "reverseInventoryOperationV2": ContractResponse<components['schemas']["InventoryOperationV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Location": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listPaymentsV2": ContractResponse<components['schemas']["PaymentPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createPaymentV2": ContractResponse<components['schemas']["PaymentDetailV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Location": string; "Cache-Control": "no-store"; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getPaymentV2": ContractResponse<components['schemas']["PaymentDetailV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store" }>;
  "attachPaymentProofV2": ContractResponse<components['schemas']["PaymentDetailV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store"; "Content-Location": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "submitPaymentReviewV2": ContractResponse<components['schemas']["PaymentDetailV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store"; "Content-Location": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "reviewPaymentV2": ContractResponse<components['schemas']["PaymentDetailV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store"; "Content-Location": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "reversePaymentV2": ContractResponse<components['schemas']["PaymentDetailV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "ETag": string; "Cache-Control": "no-store"; "Content-Location": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listDocumentsV2": ContractResponse<components['schemas']["DocumentPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "listOrderDocumentsV2": ContractResponse<components['schemas']["DocumentPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createOrderDocumentV2": ContractResponse<components['schemas']["DocumentV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Location": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getDocumentV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string }>;
  "updateDocumentDraftV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listDocumentVersionsV2": ContractResponse<components['schemas']["DocumentVersionPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createDocumentVersionV2": ContractResponse<components['schemas']["DocumentVersionV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Location": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getDocumentVersionV2": ContractResponse<components['schemas']["DocumentVersionV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string }>;
  "listDocumentActivityV2": ContractResponse<components['schemas']["ActivityPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "attachDocumentRelationV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "detachDocumentRelationV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "submitDocumentV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "approveDocumentV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "rejectDocumentV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "finalizeDocumentV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "retryDocumentRenderV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "issueDocumentV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "voidDocumentV2": ContractResponse<components['schemas']["DocumentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listDeliveriesV2": ContractResponse<components['schemas']["DeliveryPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "getOrderDeliveryV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string }>;
  "createOrderDeliveryV2": ContractResponse<components['schemas']["DeliveryV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Location": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getDeliveryV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string }>;
  "updateDeliveryV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listDeliveryActivityV2": ContractResponse<components['schemas']["ActivityPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "reassignDeliveryV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "startDeliveryV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "completeDeliveryMilestoneV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "skipDeliveryMilestoneV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "reportDeliveryExceptionV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "resolveDeliveryExceptionV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "correctDeliveryV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "reopenDeliveryV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "cancelDeliveryV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "attachDeliveryEvidenceV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "detachDeliveryEvidenceV2": ContractResponse<components['schemas']["DeliveryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listTasksV2": ContractResponse<components['schemas']["TaskPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createTaskV2": ContractResponse<components['schemas']["TaskV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Location": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getTaskV2": ContractResponse<components['schemas']["TaskV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string }>;
  "updateTaskV2": ContractResponse<components['schemas']["TaskV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "listTaskActivityV2": ContractResponse<components['schemas']["ActivityPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "listTaskCommentsV2": ContractResponse<components['schemas']["TaskCommentPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "createTaskCommentV2": ContractResponse<components['schemas']["TaskCommentV2"], 201, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Location": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "startTaskV2": ContractResponse<components['schemas']["TaskV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "completeTaskV2": ContractResponse<components['schemas']["TaskV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "cancelTaskV2": ContractResponse<components['schemas']["TaskV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "reopenTaskV2": ContractResponse<components['schemas']["TaskV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "reassignTaskV2": ContractResponse<components['schemas']["TaskV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "addTaskDependencyV2": ContractResponse<components['schemas']["TaskV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "removeTaskDependencyV2": ContractResponse<components['schemas']["TaskV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "detachTaskCommentAttachmentV2": ContractResponse<components['schemas']["TaskCommentV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "ETag": string; "Idempotent-Replay"?: "true" }> | ContractResponse<components['schemas']["CommandStatusInProgressV2"], 202, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store"; "Content-Location": "/api/v2/commands/status"; "Retry-After": string; "Idempotent-Replay"?: "true" }>;
  "getWorkbenchSummaryV2": ContractResponse<components['schemas']["WorkbenchSummaryV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "getCurrentOrganizationTreeV2": ContractResponse<components['schemas']["OrganizationTreeV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "listOrganizationUsersV2": ContractResponse<components['schemas']["IdentityUserPageV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
  "getGrantableAccessCatalogV2": ContractResponse<components['schemas']["GrantableAccessCatalogV2"], 200, { "X-Request-ID": components['schemas']["Uuid"]; "Cache-Control": "no-store" }>;
};
export type OperationErrorMap = {
  "getCsrfTokenV2": components['schemas']["Problem400"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getCurrentSessionV2": components['schemas']["Problem401"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getCommandStatusV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listProductsV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createProductV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getProductV2": components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "updateProductV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listSkusV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createSkuV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getSkuV2": components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "updateSkuV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listOrdersV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createOrderV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getOrderV2": components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "updateOrderV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "transitionOrderV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getFileStatusV2": components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createFileDownloadIntentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listInventoryBalancesV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listInventoryMovementsV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listInventoryReservationsV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getInventoryReservationV2": components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "releaseInventoryReservationV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "issueInventoryReservationV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "listSimpleInventoryObservationsV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createSimpleInventoryObservationV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem409"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "getSimpleInventoryObservationV2": components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getInventoryOperationV2": components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createInitialReceiptV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem409"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "createInventoryReceiptV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem409"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "createInventoryAdjustmentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem409"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "reverseInventoryOperationV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "listPaymentsV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createPaymentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "getPaymentV2": components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "attachPaymentProofV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "submitPaymentReviewV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "reviewPaymentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "reversePaymentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "listDocumentsV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listOrderDocumentsV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createOrderDocumentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "getDocumentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "updateDocumentDraftV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "listDocumentVersionsV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createDocumentVersionV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "getDocumentVersionV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listDocumentActivityV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "attachDocumentRelationV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "detachDocumentRelationV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "submitDocumentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "approveDocumentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "rejectDocumentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "finalizeDocumentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "retryDocumentRenderV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "issueDocumentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "voidDocumentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "listDeliveriesV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getOrderDeliveryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createOrderDeliveryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "getDeliveryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "updateDeliveryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "listDeliveryActivityV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "reassignDeliveryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "startDeliveryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "completeDeliveryMilestoneV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "skipDeliveryMilestoneV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "reportDeliveryExceptionV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "resolveDeliveryExceptionV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "correctDeliveryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "reopenDeliveryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "cancelDeliveryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "attachDeliveryEvidenceV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "detachDeliveryEvidenceV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "listTasksV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createTaskV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "getTaskV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "updateTaskV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "listTaskActivityV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listTaskCommentsV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "createTaskCommentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "startTaskV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "completeTaskV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "cancelTaskV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "reopenTaskV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "reassignTaskV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "addTaskDependencyV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "removeTaskDependencyV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "detachTaskCommentAttachmentV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem409Joyho40V2"] | components['schemas']["Problem412Joyho40V2"] | components['schemas']["Problem422Joyho40V2"] | components['schemas']["Problem428"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["MutationRecovery503ProblemV2"];
  "getWorkbenchSummaryV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getCurrentOrganizationTreeV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "listOrganizationUsersV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
  "getGrantableAccessCatalogV2": components['schemas']["Problem400"] | components['schemas']["Problem401"] | components['schemas']["Problem403"] | components['schemas']["Problem404"] | components['schemas']["Problem429"] | components['schemas']["Problem500"] | components['schemas']["Problem502"] | components['schemas']["Problem503"];
};
export class ApiProblemError<Id extends OperationId = OperationId> extends Error {
  constructor(readonly status: number, readonly problem: OperationErrorMap[Id], readonly headers: Readonly<Record<string, string>>) { super('API request failed.'); this.name = 'ApiProblemError'; }
}
export class GeneratedV2Client {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;
  constructor(private readonly options: GeneratedV2ClientOptions) { this.baseUrl = (options.baseUrl ?? '/api/v2').replace(/\/$/, ''); this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis); }
  async call<Id extends OperationId>(operationId: Id, input: OperationInputMap[Id]): Promise<OperationResponseMap[Id]> {
    const operation = operations[operationId];
    validateOperationInput(operation, input as Record<string, unknown>, this.options.validator);
    const pathParams = { ...(('pathParams' in input ? input.pathParams : {}) ?? {}) } as Record<string, string>;
    const path = operation.path.replace(/\{([^}]+)\}/g, (_match, name: string) => encodeURIComponent(pathParams[name] ?? (() => { throw new Error('Missing path parameter: ' + name); })()));
    const absolute = /^https?:\/\//i.test(this.baseUrl);
    const url = absolute ? new URL(this.baseUrl + path) : new URL(this.baseUrl + path, 'http://v2-contract.invalid');
    for (const [key, value] of Object.entries(('query' in input ? input.query : {}) ?? {})) if (value !== undefined) { if (Array.isArray(value)) for (const item of value) url.searchParams.append(key, String(item)); else url.searchParams.set(key, String(value)); }
    const headers = new Headers({ Accept: 'application/json', ...(('headers' in input ? input.headers : undefined) as Record<string, string> | undefined) });
    const body = 'body' in input ? input.body : undefined;
    if (body !== undefined && !headers.has('content-type')) headers.set('content-type', 'application/json');
    const response = await this.fetchImpl(absolute ? url.toString() : url.pathname + url.search, { method: operation.method, credentials: 'include', headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const contract = (operation.responses as Record<string, { schema?: string; headers?: Record<string, { required: boolean; schema?: object }> }>)[String(response.status)];
    if (contract === undefined) throw new Error('Undeclared HTTP status ' + response.status);
    const payload = await response.text().then((text) => text.length === 0 ? undefined : JSON.parse(text) as unknown);
    const responseHeaders: Record<string, string> = {}; for (const [name, header] of Object.entries(contract.headers ?? {})) { const value = response.headers.get(name); if (value === null && header.required) throw new Error('Missing required response header ' + name); if (value !== null && header.schema !== undefined && !this.options.validator.validateSchema(header.schema, value)) throw new Error('Invalid response header ' + name); if (value !== null) responseHeaders[name] = value; }
    for (const name of ['X-Request-ID', 'ETag', 'Location', 'Content-Location', 'Cache-Control', 'Retry-After', 'Idempotent-Replay']) if (!(name in (contract.headers ?? {})) && response.headers.get(name) !== null) throw new Error('Forbidden response header ' + name);
    if (contract.schema !== undefined && !this.options.validator.validate(contract.schema, payload)) throw new Error('Invalid response schema ' + contract.schema); if (contract.schema === 'OrderV2') validateOrderState(payload); if (contract.schema === 'OrderPage') for (const item of (payload as { readonly data?: readonly unknown[] }).data ?? []) validateOrderState(item);
    validateResponseSemantics(operation, response.status, payload, responseHeaders, { ...input, pathParams });
    if (!response.ok) throw new ApiProblemError(response.status, payload as OperationErrorMap[Id], responseHeaders);
    return { status: response.status, data: payload as OperationResponseMap[Id], headers: responseHeaders } as unknown as OperationResponseMap[Id];
  }
}
function findHeader(headers: Record<string, unknown> | undefined, name: string): unknown { const key = Object.keys(headers ?? {}).find((candidate) => candidate.toLowerCase() === name.toLowerCase()); return key === undefined ? undefined : headers?.[key]; }
function validateOperationInput(operation: { readonly operationId: string; readonly parameters?: readonly { readonly name: string; readonly in: string; readonly required?: boolean; readonly schema?: object }[]; readonly requestSchema?: string; readonly cursorBinding?: { readonly resource?: string; readonly defaultSort?: string } }, input: Record<string, unknown>, validator: RuntimeValidator): void {
  const containers: Record<string, Record<string, unknown> | undefined> = { path: (input.pathParams as Record<string, unknown> | undefined), query: (input.query as Record<string, unknown> | undefined), header: (input.headers as Record<string, unknown> | undefined) };
  const declaredHeaders = new Set((operation.parameters ?? []).filter((parameter) => parameter.in === 'header').map((parameter) => parameter.name.toLowerCase()));
  for (const parameter of operation.parameters ?? []) { const value = parameter.in === 'header' ? findHeader(containers.header, parameter.name) : containers[parameter.in]?.[parameter.name]; if (value === undefined) { if (parameter.required) throw new Error('Missing required ' + parameter.in + ' parameter: ' + parameter.name); continue; } if (parameter.in === 'header' && typeof value !== 'string') throw new Error('Invalid header: ' + parameter.name); if (parameter.schema !== undefined && !validator.validateSchema(parameter.schema, value)) throw new Error('Invalid ' + parameter.in + ' parameter: ' + parameter.name); }
  for (const name of Object.keys(containers.header ?? {})) if (!declaredHeaders.has(name.toLowerCase())) throw new Error('Unknown header: ' + name);
  if (operation.requestSchema !== undefined) { if (!Object.hasOwn(input, 'body') || !validator.validate(operation.requestSchema, input.body)) throw new Error('Invalid ' + operation.requestSchema + ' request body.'); } else if (Object.hasOwn(input, 'body')) throw new Error('Operation does not accept a request body.');
  validateSemanticInput(operation, input, validator);
}
function validateSemanticInput(operation: { readonly operationId: string; readonly parameters?: readonly { readonly name: string; readonly in: string; readonly schema?: { readonly type?: string } }[]; readonly cursorBinding?: { readonly resource?: string; readonly defaultSort?: string } }, input: Record<string, unknown>, validator: RuntimeValidator): void {
  const query = input.query as Record<string, unknown> | undefined; if (query !== undefined) { const declared = new Map((operation.parameters ?? []).filter((parameter) => parameter.in === 'query').map((parameter) => [parameter.name, parameter])); for (const [key, value] of Object.entries(query)) { const parameter = declared.get(key); if (parameter === undefined || (Array.isArray(value) && parameter.schema?.type !== 'array')) throw new Error('Invalid or duplicate query parameter: ' + key); } } if (operation.cursorBinding && query?.['page[after]'] !== undefined) validateCursorBinding(operation, query);
  const body = input.body as Record<string, unknown> | undefined; if (operation.operationId === 'updateOrderV2' && body?.lines !== undefined) { const ids = new Set<string>(); const images = new Set<string>(); for (const line of body.lines as Array<Record<string, unknown>>) { if (line.lineId !== null && ids.has(String(line.lineId))) throw new Error('Duplicate replacement lineId'); if (line.lineId !== null) ids.add(String(line.lineId)); if (line.imageFileId !== null && images.has(String(line.imageFileId))) throw new Error('An image file cannot be reused by multiple lines'); if (line.imageFileId !== null) images.add(String(line.imageFileId)); } }
}
function validateCursorBinding(operation: { readonly operationId: string; readonly cursorBinding?: { readonly resource?: string; readonly defaultSort?: string } }, query: Record<string, unknown>): void {
  const raw = String(query['page[after]']); if (!/^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(raw)) throw new Error('Invalid opaque cursor');
}
function canonicalFilters(query: Record<string, unknown>): string { return JSON.stringify(Object.fromEntries(Object.entries(query).filter(([key]) => key.startsWith('filter[')).sort(([a], [b]) => a.localeCompare(b)))); }
function nextOrderStage(stage: string | undefined): string | undefined {
  return ({ INITIAL_CONTACT: 'QUOTING', QUOTING: 'QUOTE_FOLLOW_UP', QUOTE_FOLLOW_UP: 'DEPOSIT_PENDING', DEPOSIT_PENDING: 'DEPOSIT_CONFIRMED', DEPOSIT_CONFIRMED: 'FULFILLMENT', FULFILLMENT: 'FOB_COMPLETED', FOB_COMPLETED: 'CLOSED' } as Record<string, string>)[stage ?? ''];
}
function validateOrderState(payload: unknown): void {
  const order = payload as { status?: string; stage?: string; currency?: string; capabilities?: string[]; allowedTransitions?: Array<{ action?: string; toStage?: string }> };
  const caps = order.capabilities ?? [];
  const transitions = order.allowedTransitions ?? [];
  const terminal = order.status === 'FULFILLED' || order.status === 'CANCELLED' || order.stage === 'CLOSED';
  if (terminal) {
    if (caps.length !== 0 || transitions.length !== 0) throw new Error('terminal order state must expose empty capabilities and allowedTransitions');
  } else {
    const canUpdate = order.status === 'DRAFT' && ['INITIAL_CONTACT', 'QUOTING', 'QUOTE_FOLLOW_UP'].includes(order.stage ?? '');
    const canTransition = nextOrderStage(order.stage) !== undefined;
    const allowedCaps = new Set([...(canUpdate ? ['order.update'] : []), ...(canTransition ? ['order.transition'] : [])]);
    if (caps.length !== new Set(caps).size || caps.some((cap) => !allowedCaps.has(cap))) throw new Error('order capabilities do not match independent permission projection');
    if (caps.includes('order.update') && !canUpdate) throw new Error('order.update is not allowed for this status/stage');
    if (caps.includes('order.transition') && !canTransition) throw new Error('order.transition is not allowed for this stage');
    const expectedTransitions = caps.includes('order.transition') ? [{ action: 'ADVANCE', toStage: nextOrderStage(order.stage) }, { action: 'CANCEL' }] : [];
    if (JSON.stringify(transitions) !== JSON.stringify(expectedTransitions)) throw new Error('allowedTransitions do not match independent transition capability');
  }
  validateOrderLines(order);
}
function validateOrderLines(order: { currency?: string; lines?: unknown[] }): void {
  for (const line of order.lines ?? []) {
    const value = line as { itemKind?: string; currency?: string; priceSnapshot?: { sourceKind?: string; sourceCurrency?: string }; fxSnapshot?: { baseCurrency?: string; quoteCurrency?: string } | null };
    if (value.itemKind === 'STANDARD') {
      if (value.priceSnapshot?.sourceKind !== 'CATALOG_POLICY') throw new Error('STANDARD line must use CATALOG_POLICY price snapshot');
      const sameCurrency = value.priceSnapshot?.sourceCurrency === order.currency;
      if (sameCurrency) { if (value.fxSnapshot !== null) throw new Error('STANDARD same-currency snapshot must not carry FX'); }
      else if (value.fxSnapshot === null || value.fxSnapshot === undefined || value.fxSnapshot.baseCurrency !== value.priceSnapshot?.sourceCurrency || value.fxSnapshot.quoteCurrency !== order.currency) throw new Error('STANDARD FX currency mismatch');
    } else if (value.itemKind === 'NON_STANDARD') {
      if (value.priceSnapshot?.sourceKind !== 'MANUAL_QUOTE' || value.priceSnapshot.sourceCurrency !== order.currency || value.fxSnapshot !== null) throw new Error('NON_STANDARD snapshot semantics are invalid');
    }
  }
}
function validateReservationCommandResponse(operationId: string, payload: unknown, input: Record<string, unknown>): void {
  const result = payload as { reservation?: { id?: unknown }; operation?: { operationType?: unknown; lines?: unknown[] } };
  const expectedType = operationId === 'releaseInventoryReservationV2' ? 'RELEASE' : 'ISSUE';
  if (result.operation?.operationType !== expectedType) throw new Error('reservation command operation type must match invoked operation');
  const pathReservationId = (input.pathParams as Record<string, unknown> | undefined)?.reservationId;
  if (result.reservation?.id !== pathReservationId) throw new Error('reservation command result reservation id must match path parameter');
  const requestLines = ((input.body as { lines?: unknown[] } | undefined)?.lines ?? []) as Array<{ reservationLineId?: unknown; quantity?: unknown }>;
  const operationLines = (result.operation?.lines ?? []) as Array<{ reservationLineId?: unknown; quantity?: unknown }>;
  const key = (line: { reservationLineId?: unknown; quantity?: unknown }) => String(line.reservationLineId) + '|' + String(line.quantity);
  if (requestLines.map(key).sort().join(',') !== operationLines.map(key).sort().join(',')) throw new Error('reservation command operation lines must match request lines');
}
function validateResponseSemantics(operation: { readonly operationId: string; readonly locationTemplate?: string; readonly locationBinding?: { readonly template: string; readonly responseId: string; readonly pathParams?: Record<string, string>; readonly bodyBindings?: readonly { readonly response: string; readonly request: string; readonly source?: 'body' | 'pathParams'; readonly allowRedacted?: boolean }[] }; readonly responses?: Record<string, { readonly headers?: Record<string, unknown> }> }, status: number, payload: unknown, headers: Record<string, string>, input: Record<string, unknown>): void {
  const state = (payload as { state?: string } | undefined)?.state;
  const retry = headers['Retry-After'];
  const replay = headers['Idempotent-Replay'];
  const declaredReplay = operation.responses?.[String(status)]?.headers?.['Idempotent-Replay'] !== undefined;
  if (status >= 400 && (payload as { status?: unknown } | undefined)?.status !== status) throw new Error('Problem status must match HTTP status');
  if (status >= 400 && (payload as { requestId?: unknown } | undefined)?.requestId !== headers['X-Request-ID']) throw new Error('Problem requestId must match X-Request-ID');
  if (replay !== undefined && replay !== 'true') throw new Error('Idempotent-Replay must be true');
  if (replay !== undefined && !declaredReplay) throw new Error('Idempotent-Replay is forbidden for this response');
  if (replay !== undefined && (status === 502 || status === 503 || (status === 500 && (payload as { retryable?: boolean } | undefined)?.retryable === true))) throw new Error('recoverable problem cannot be replayed');
  if ((status === 429 || status === 500 || status === 502 || status === 503) && headers['Cache-Control'] !== 'no-store') throw new Error('Problem response requires Cache-Control no-store');
  if (operation.operationId === 'getCommandStatusV2') {
    const commandOperation = findHeader(input.headers as Record<string, unknown> | undefined, 'X-Command-Operation');
    if (commandOperation !== undefined && (payload as { operationId?: unknown } | undefined)?.operationId !== commandOperation) throw new Error('CommandStatus operationId must match X-Command-Operation');
    if ((state === 'IN_PROGRESS' || state === 'RECOVERY_REQUIRED') && retry === undefined) throw new Error(state + ' command status requires Retry-After');
    if (state !== 'IN_PROGRESS' && state !== 'RECOVERY_REQUIRED' && retry !== undefined) throw new Error('terminal command status forbids Retry-After');
    if (headers['Content-Location'] !== '/api/v2/commands/status') throw new Error('command status Content-Location must be canonical');
  }
  if (['releaseInventoryReservationV2', 'issueInventoryReservationV2', 'createSimpleInventoryObservationV2', 'createInitialReceiptV2', 'createInventoryReceiptV2', 'createInventoryAdjustmentV2', 'reverseInventoryOperationV2', 'createPaymentV2', 'attachPaymentProofV2', 'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2'].includes(operation.operationId) && (status === 202 || status === 503)) {
    const observedOperationId = status === 503 ? (payload as { meta?: { operationId?: unknown } } | undefined)?.meta?.operationId : (payload as { operationId?: unknown } | undefined)?.operationId;
    if (observedOperationId !== operation.operationId) throw new Error('Command response operationId must match invoked operation');
  }
  if (status === 202 && operation.operationId !== 'getCommandStatusV2' && retry === undefined) throw new Error('202 command response requires Retry-After');
  for (const name of ['Location', 'Content-Location']) { const value = headers[name]; if (value !== undefined && (!/^\/api\/v2\//.test(value) || /[?#]/.test(value))) throw new Error('Invalid canonical href header ' + name); }
  if (status === 202 && headers['Content-Location'] !== '/api/v2/commands/status') throw new Error('202 Content-Location must be the command status resource');
  if (status === 201 && operation.operationId.startsWith('create')) {
    const binding = operation.locationBinding;
    const get = (value: unknown, path: string): unknown => path.split('.').reduce<unknown>((current, key) => current !== null && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined, value);
    let expected: string | undefined;
    if (binding !== undefined) {
      const resourceId = get(payload, binding.responseId);
      if (typeof resourceId !== 'string' || resourceId.length === 0) throw new Error('201 Location binding is missing response resource id');
      for (const item of binding.bodyBindings ?? []) {
        const actual = get(payload, item.response);
        const requested = get(item.source === 'pathParams' ? input.pathParams : input.body, item.request);
        if (item.allowRedacted && (actual === undefined || actual === null || (typeof actual === 'object' && (actual as Record<string, unknown>).visibility === 'REDACTED'))) continue;
        if (typeof requested !== 'string' || actual !== requested) throw new Error('201 response parent binding must match request ' + item.request);
      }
      expected = binding.template.replace(/\{([^}]+)\}/g, (_match, name: string) => {
        const value = name === 'id' ? resourceId : binding.pathParams?.[name] === undefined ? undefined : get(input.pathParams, binding.pathParams[name]);
        if (typeof value !== 'string' || value.length === 0) throw new Error('201 Location binding is missing value for ' + name);
        return encodeURIComponent(value);
      });
    } else {
      const collection = ({ createProductV2: 'products', createSkuV2: 'skus', createOrderV2: 'orders' } as Record<string, string>)[operation.operationId];
      const id = (payload as { id?: unknown } | undefined)?.id;
      expected = operation.locationTemplate !== undefined ? operation.locationTemplate.replace('{id}', String(id ?? '')) : collection === undefined ? undefined : '/api/v2/' + collection + '/' + id;
      if (expected === undefined || typeof id !== 'string') throw new Error('201 Location must identify this operation collection and body id');
    }
    if (headers.Location !== expected) throw new Error('201 Location must match the canonical response and request bindings');
  }
  if (status === 200 && ['releaseInventoryReservationV2', 'issueInventoryReservationV2'].includes(operation.operationId) && (headers.Location !== undefined || headers['Content-Location'] !== undefined)) throw new Error('reservation command 200 forbids Location and Content-Location');
  if (status === 200 && ['releaseInventoryReservationV2', 'issueInventoryReservationV2'].includes(operation.operationId)) validateReservationCommandResponse(operation.operationId, payload, input);
  if (status === 200 && ['attachPaymentProofV2', 'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2'].includes(operation.operationId)) { const id = (payload as { id?: unknown } | undefined)?.id; if (typeof id !== 'string' || headers['Content-Location'] !== '/api/v2/payments/' + id) throw new Error('payment command Content-Location must identify the payment'); }
}

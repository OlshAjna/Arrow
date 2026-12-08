import { JsonAsset, resources } from 'cc';

export interface JsonAssetLoader {
    load<T>(resourcePath: string): Promise<T>;
}

export class CocosJsonResourceLoader implements JsonAssetLoader {
    public load<T>(resourcePath: string): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            resources.load(resourcePath, JsonAsset, (error, asset) => {
                // 加载失败：兼容所有异常格式，输出真实原因
                if (error) {
                    let errMsg = '未知加载错误';
                    if (typeof error === 'string') {
                        errMsg = error;
                    } else if (error && typeof error === 'object') {
                        errMsg = (error as Error).message || error.toString() || JSON.stringify(error);
                    }
                    reject(new Error(`加载资源失败 [${resourcePath}]: ${errMsg}`));
                    return;
                }

                // 资源为空
                if (!asset || asset.json === null || asset.json === undefined) {
                    reject(new Error(`资源 [${resourcePath}] 内容为空或格式无效`));
                    return;
                }

                resolve(asset.json as T);
            });
        });
    }
}
